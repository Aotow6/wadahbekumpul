"""Algoritma rekomendasi promo (fungsi murni, tanpa I/O sehingga mudah diuji).

Cara kerja
----------
1. Urutkan menu dari yang PALING SEDIKIT terjual (seri -> omzet lebih kecil,
   lalu yang terakhir laku paling lama).
2. Hitung "tingkat lambat" (0..1) tiap menu dibanding median penjualan semua menu:
       lambat = 1 - (terjual / median)      (dibatasi 0..1)
   Menu yang tidak laku sama sekali = 1.0 (diskon terbesar).
3. Besar diskon diinterpolasi sesuai tingkat lambat:
       nominal : Rp2.000 -> Rp3.000   (dibulatkan ke Rp500)
       persen  : 10% -> 20%           (dibulatkan ke 5%)
   Mode auto: harga <= batas -> nominal, harga di atasnya -> persen
   (supaya diskon Rp2-3 ribu tidak terlalu kecil di menu mahal dan
   diskon persen tidak berlebihan di menu murah).
4. Pengaman: diskon dipangkas bila membuat margin < batas minimal (butuh HPP)
   atau > porsi maksimal dari harga. Bila tidak ada ruang diskon, menu
   dilewati dan diganti menu berikutnya yang paling lambat.
"""
from __future__ import annotations

import math
import statistics
from collections.abc import Mapping, Sequence
from typing import Literal

from .config import PromoConfig
from .models import Discount, Menu, MenuSales, Recommendation, SkippedMenu

Mode = Literal["auto", "nominal", "percent"]


# ---------- Pembulatan ----------
def _round_step(value: float, step: int) -> int:
    return int(math.floor(value / step + 0.5)) * step


def _floor_step(value: float, step: int) -> int:
    return int(math.floor(value / step + 1e-9)) * step


# ---------- Peringkat ----------
def rank_by_slowest(
    menus: Sequence[Menu], sales: Mapping[int, MenuSales]
) -> list[tuple[Menu, MenuSales]]:
    """Urutkan menu dari yang paling sedikit terjual."""

    def pair(menu: Menu) -> tuple[Menu, MenuSales]:
        return menu, sales.get(menu.id) or MenuSales(menu_id=menu.id)

    def key(item: tuple[Menu, MenuSales]):
        menu, s = item
        last = s.last_sold_at
        # last None (belum pernah laku) diurutkan lebih dulu daripada yang pernah laku
        return (s.units, s.revenue, last is not None, last.timestamp() if last else 0.0, menu.id)

    return sorted((pair(m) for m in menus), key=key)


def reference_units(units: Sequence[int]) -> float:
    """Patokan 'penjualan normal': median; bila median 0, rata-rata menu yang laku."""
    if not units:
        return 0.0
    median = float(statistics.median(units))
    if median > 0:
        return median
    positives = [u for u in units if u > 0]
    return statistics.fmean(positives) if positives else 0.0


def slowness(units: int, reference: float) -> float:
    """0 = laku normal (>= median), 1 = tidak laku sama sekali."""
    if reference <= 0:
        return 1.0
    return min(1.0, max(0.0, 1.0 - units / reference))


# ---------- Diskon ----------
def choose_kind(price: int, mode: Mode, cfg: PromoConfig) -> Literal["nominal", "percent"]:
    if mode in ("nominal", "percent"):
        return mode
    return "nominal" if price <= cfg.nominal_max_price else "percent"


def propose_discount(
    price: int, kind: Literal["nominal", "percent"], t: float, cfg: PromoConfig
) -> tuple[int, int]:
    """Kembalikan (value, amount_rp) sebelum pengaman margin."""
    if kind == "nominal":
        raw = cfg.min_nominal + t * (cfg.max_nominal - cfg.min_nominal)
        value = min(cfg.max_nominal, max(cfg.min_nominal, _round_step(raw, cfg.price_step)))
        amount = value
    else:
        raw = cfg.min_percent + t * (cfg.max_percent - cfg.min_percent)
        value = min(cfg.max_percent, max(cfg.min_percent, _round_step(raw, 5)))
        promo_price = _round_step(price * (1 - value / 100), cfg.price_step)
        amount = price - promo_price
    return value, max(amount, cfg.price_step)


def max_allowed_amount(menu: Menu, cfg: PromoConfig) -> tuple[int, bool]:
    """Potongan terbesar yang aman. Return (rupiah, margin_diperiksa)."""
    limit = menu.price * cfg.max_discount_share
    checked = menu.hpp is not None
    if checked:
        floor_price = menu.hpp / (1 - cfg.min_margin)  # harga terendah agar margin >= min_margin
        limit = min(limit, menu.price - floor_price)
    return _floor_step(max(limit, 0.0), cfg.price_step), checked


# ---------- Orkestrasi ----------
def recommend(
    menus: Sequence[Menu],
    sales: Mapping[int, MenuSales],
    cfg: PromoConfig,
    *,
    days: int,
    top_n: int = 5,
    mode: Mode = "auto",
) -> tuple[list[Recommendation], list[SkippedMenu], list[str]]:
    warnings: list[str] = []
    if not menus:
        return [], [], ["Tidak ada menu aktif."]

    ranked = rank_by_slowest(menus, sales)
    if sum(s.units for _, s in ranked) == 0:
        return [], [], [
            f"Tidak ada penjualan dalam {days} hari terakhir, jadi menu yang "
            "paling lambat tidak bisa ditentukan."
        ]

    ref = reference_units([s.units for _, s in ranked])
    recs: list[Recommendation] = []
    skipped: list[SkippedMenu] = []

    for menu, s in ranked:
        if len(recs) >= top_n:
            break
        if menu.price <= 0:
            skipped.append(SkippedMenu(menu_id=menu.id, name=menu.name, units_sold=s.units,
                                       reason="Harga menu tidak valid."))
            continue

        t = slowness(s.units, ref)
        kind = choose_kind(menu.price, mode, cfg)
        value, amount = propose_discount(menu.price, kind, t, cfg)

        max_amount, margin_checked = max_allowed_amount(menu, cfg)
        capped = amount > max_amount
        if capped:
            amount = max_amount
        if amount < cfg.price_step:
            skipped.append(SkippedMenu(
                menu_id=menu.id, name=menu.name, units_sold=s.units,
                reason="Margin terlalu tipis, tidak ada ruang aman untuk diskon.",
            ))
            continue

        promo_price = menu.price - amount
        effective = round(amount / menu.price * 100, 1)
        if capped:  # label disesuaikan dengan potongan sebenarnya
            value = amount if kind == "nominal" else int(effective)

        margin = None
        if menu.hpp is not None:
            margin = round((promo_price - menu.hpp) / promo_price, 4)

        if s.units == 0:
            reason = f"Tidak terjual sama sekali dalam {days} hari terakhir."
        else:
            reason = f"Hanya terjual {s.units} porsi dalam {days} hari terakhir (median menu: {ref:g})."
        if capped:
            reason += " Diskon dipangkas agar margin/harga tetap aman."
        if not margin_checked:
            reason += " HPP belum tersedia sehingga margin tidak bisa diperiksa."

        recs.append(Recommendation(
            rank=len(recs) + 1,
            menu_id=menu.id,
            name=menu.name,
            category=menu.category,
            units_sold=s.units,
            revenue=s.revenue,
            last_sold_at=s.last_sold_at,
            original_price=menu.price,
            promo_price=promo_price,
            discount=Discount(type=kind, value=value, amount_rp=amount, effective_percent=effective),
            margin_checked=margin_checked,
            promo_margin_pct=margin,
            capped=capped,
            reason=reason,
        ))

    if len(recs) < top_n:
        warnings.append(
            f"Hanya {len(recs)} menu yang layak diberi diskon dari {top_n} yang diminta."
        )
    return recs, skipped, warnings
