"""Model prediksi jam ramai (fungsi murni, tanpa I/O sehingga mudah diuji).

Model: rata-rata musiman berbobot "hari yang sama di minggu-minggu lalu"
------------------------------------------------------------------------
Untuk memprediksi hari target (mis. Sabtu), model memakai K Sabtu terakhir:

1. Bobot kebaruan   w = 0.5 ** (umur_minggu / half_life)   -> minggu lalu lebih berpengaruh.
2. Hari kosong (0 transaksi, mis. libur/tutup/data hilang) dibuang dari histori.
3. Jam buka dipelajari dari data (jam yang sering ada transaksi) atau dipaksa lewat OPEN/CLOSE_HOUR.
4. Tiap jam: pencilan dipangkas (Hampel/MAD), lalu dihitung rata-rata & simpangan berbobot
   -> perkiraan + rentang wajar (rata-rata +- simpangan).
5. Perataan ringan antar-jam bertetangga (hanya antar jam buka) untuk meredam derau data
   yang jarang (mis. 0-5 transaksi per jam).
6. Level ramai ditentukan relatif terhadap rata-rata jam buka hari itu:
   sepi < 0.6x, normal, ramai >= 1.2x, sangat_ramai >= 1.6x.
7. Uji mundur (rolling-origin backtest): tiap minggu lampau diprediksi memakai minggu-minggu
   sebelumnya, lalu dibandingkan dengan kenyataan dan dengan baseline "salin minggu lalu".
"""
from __future__ import annotations

import math
import statistics
from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, timedelta

from .config import ForecastConfig
from .models import (Accuracy, BusyWindow, DataQuality, DayForecast, DayProfile, Expected,
                     HourForecast, Level, Metric, Peak, Source)

METRICS: tuple[str, ...] = ("transactions", "cups", "sales")
WEEKDAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]
BUSY_LEVELS = {"ramai", "sangat_ramai"}
MODEL_NAME = "weighted-seasonal-average (hari yang sama, bobot kebaruan, perataan antar-jam)"


class InvalidRequestError(ValueError):
    """Permintaan tidak masuk akal (mis. tanggal terlalu jauh)."""


class InsufficientDataError(RuntimeError):
    """Histori belum cukup untuk membuat prediksi."""


# ---------- Utilitas ----------
def label(hour: int) -> str:
    return f"{hour:02d}:00-{(hour + 1) % 24:02d}:00"


def history_dates(target: date, today: date, weeks: int) -> list[date]:
    """Tanggal 'hari yang sama' sebelum target, terbaru lebih dulu; hanya yang sudah lewat."""
    d = target - timedelta(days=7)
    while d >= today:          # hari ini belum lengkap, masa depan belum ada datanya
        d -= timedelta(days=7)
    return [d - timedelta(days=7 * i) for i in range(weeks)]


def recency_weights(target: date, days: Sequence[date], half_life_weeks: float) -> list[float]:
    return [0.5 ** (((target - d).days / 7.0) / half_life_weeks) for d in days]


def hampel_clip(values: Sequence[float], k: float) -> list[float]:
    """Pangkas pencilan ke median +- k*1.4826*MAD (hanya bila data >= 4 dan MAD > 0)."""
    vals = list(values)
    if len(vals) < 4:
        return vals
    med = statistics.median(vals)
    mad = statistics.median(abs(v - med) for v in vals)
    if mad == 0:
        return vals
    bound = k * 1.4826 * mad
    return [min(med + bound, max(med - bound, v)) for v in vals]


def weighted_mean_std(values: Sequence[float], weights: Sequence[float]) -> tuple[float, float]:
    total = sum(weights)
    mean = sum(v * w for v, w in zip(values, weights)) / total
    var = sum(w * (v - mean) ** 2 for v, w in zip(values, weights)) / total
    return mean, math.sqrt(var)


def open_mask(profiles: Sequence[DayProfile], cfg: ForecastConfig) -> list[bool]:
    if cfg.open_hour is not None and cfg.close_hour is not None:
        return [cfg.open_hour <= h < cfg.close_hour for h in range(24)]
    need = max(1, math.ceil(cfg.min_open_share * len(profiles)))
    mask = [sum(1 for p in profiles if p.transactions[h] > 0) >= need for h in range(24)]
    if not any(mask):  # fallback: jam mana pun yang pernah ada transaksi
        mask = [any(p.transactions[h] > 0 for p in profiles) for h in range(24)]
    return mask


def smooth_values(values: Sequence[float], mask: Sequence[bool], alpha: float) -> list[float]:
    """Perataan kernel [alpha, 1, alpha] yang dinormalisasi, hanya antar jam buka."""
    out = [0.0] * 24
    for h in range(24):
        if not mask[h]:
            continue
        num, den = values[h], 1.0
        for nb in (h - 1, h + 1):
            if 0 <= nb < 24 and mask[nb]:
                num += alpha * values[nb]
                den += alpha
        out[h] = num / den
    return out


# ---------- Inti model ----------
@dataclass
class RawForecast:
    mask: list[bool]
    values: dict[str, list[float]]
    low: dict[str, list[float]]
    high: dict[str, list[float]]


def fit_predict(target: date, history: Sequence[DayProfile], cfg: ForecastConfig,
                *, smooth: bool = True) -> RawForecast:
    weights = recency_weights(target, [p.day for p in history], cfg.half_life_weeks)
    mask = open_mask(history, cfg)
    values: dict[str, list[float]] = {}
    low: dict[str, list[float]] = {}
    high: dict[str, list[float]] = {}
    for metric in METRICS:
        mean, lo, hi = [0.0] * 24, [0.0] * 24, [0.0] * 24
        for h in range(24):
            if not mask[h]:
                continue
            obs = hampel_clip([p.series(metric)[h] for p in history], cfg.hampel_k)
            m, s = weighted_mean_std(obs, weights)
            mean[h], lo[h], hi[h] = m, max(0.0, m - s), m + s
        if smooth and cfg.smooth_alpha > 0:
            mean, lo, hi = (smooth_values(a, mask, cfg.smooth_alpha) for a in (mean, lo, hi))
        values[metric], low[metric], high[metric] = mean, lo, hi
    return RawForecast(mask, values, low, high)


def classify(values: Sequence[float], mask: Sequence[bool], cfg: ForecastConfig
             ) -> tuple[list[Level], list[float]]:
    open_vals = [values[h] for h in range(24) if mask[h]]
    mean = sum(open_vals) / len(open_vals) if open_vals else 0.0
    levels: list[Level] = []
    ratios: list[float] = []
    for h in range(24):
        if not mask[h]:
            levels.append("tutup")
            ratios.append(0.0)
            continue
        r = values[h] / mean if mean > 0 else 0.0
        ratios.append(round(r, 2))
        if r >= cfg.very_busy_ratio:
            levels.append("sangat_ramai")
        elif r >= cfg.busy_ratio:
            levels.append("ramai")
        elif r < cfg.quiet_ratio:
            levels.append("sepi")
        else:
            levels.append("normal")
    return levels, ratios


def busy_windows(levels: Sequence[Level], values: Sequence[float]) -> list[BusyWindow]:
    """Gabungkan jam ramai yang berurutan menjadi jendela waktu."""
    windows: list[BusyWindow] = []
    h = 0
    while h < 24:
        if levels[h] in BUSY_LEVELS:
            start = h
            while h + 1 < 24 and levels[h + 1] in BUSY_LEVELS:
                h += 1
            hours = range(start, h + 1)
            top: Level = "sangat_ramai" if any(levels[x] == "sangat_ramai" for x in hours) else "ramai"
            windows.append(BusyWindow(
                start_hour=start, end_hour=h + 1,
                label=f"{start:02d}:00-{(h + 1) % 24:02d}:00",
                level=top,
                avg_expected=round(sum(values[x] for x in hours) / len(hours), 1),
            ))
        h += 1
    return windows


# ---------- Uji mundur ----------
def backtest(valid: Sequence[DayProfile], cfg: ForecastConfig, metric: str, *,
             smooth: bool = True) -> Accuracy | None:
    """Tiap minggu (setelah >= min_backtest_train minggu pertama) diprediksi dari minggu sebelumnya."""
    ordered = sorted(valid, key=lambda p: p.day)
    err = base_err = actual_sum = 0.0
    hits = folds = 0
    for j in range(cfg.min_backtest_train, len(ordered)):
        actual = ordered[j].series(metric)
        train = ordered[:j]
        pred = fit_predict(ordered[j].day, train, cfg, smooth=smooth).values[metric]
        last_week = ordered[j - 1].series(metric)
        err += sum(abs(pred[h] - actual[h]) for h in range(24))
        base_err += sum(abs(last_week[h] - actual[h]) for h in range(24))
        actual_sum += sum(actual)
        pa = max(range(24), key=lambda h: (pred[h], -h))
        aa = max(range(24), key=lambda h: (actual[h], -h))
        hits += abs(pa - aa) <= 1
        folds += 1
    if folds == 0 or actual_sum <= 0:
        return None
    return Accuracy(folds=folds, wape=round(err / actual_sum, 3),
                    baseline_wape=round(base_err / actual_sum, 3),
                    peak_hit_rate=round(hits / folds, 2))


# ---------- Perakitan hasil ----------
def build_forecast(target: date, today: date, profiles: Mapping[date, DayProfile],
                   cfg: ForecastConfig, *, weeks: int, metric: Metric,
                   smooth: bool, source: Source) -> DayForecast:
    wanted = history_dates(target, today, weeks)
    missing = sorted(d for d in wanted if d not in profiles)
    available = sorted((profiles[d] for d in wanted if d in profiles), key=lambda p: p.day)
    closed = [p.day for p in available if p.total_transactions == 0]
    valid = [p for p in available if p.total_transactions > 0]
    if not valid:
        raise InsufficientDataError(
            f"Belum ada data penjualan pada hari {WEEKDAYS[target.weekday()]} di {weeks} minggu "
            "terakhir, jadi jam ramai belum bisa diprediksi."
        )

    raw = fit_predict(target, valid, cfg, smooth=smooth)
    values = raw.values[metric]
    levels, ratios = classify(values, raw.mask, cfg)

    open_hours = [h for h in range(24) if raw.mask[h]]
    top = sorted(open_hours, key=lambda h: (-values[h], h))[: cfg.top_n_peak]
    peak = Peak(hour=top[0] if top else None, label=label(top[0]) if top else None,
                expected=round(values[top[0]], 1) if top else None, top_hours=top)

    hours = [
        HourForecast(
            hour=h, label=label(h), level=levels[h],
            expected=Expected(
                transactions=round(raw.values["transactions"][h], 1),
                cups=round(raw.values["cups"][h], 1),
                sales=int(round(raw.values["sales"][h])),
            ),
            range_low=round(raw.low[metric][h], 1), range_high=round(raw.high[metric][h], 1),
            load_index=ratios[h],
        )
        for h in range(24)
    ]

    n = len(valid)
    confidence = "tinggi" if n >= 6 else "sedang" if n >= 3 else "rendah"
    warnings: list[str] = []
    if closed:
        warnings.append(f"{len(closed)} hari tanpa transaksi diabaikan dari histori (libur/tutup/data kosong).")
    if missing:
        warnings.append(f"{len(missing)} hari gagal diambil dari API kafe; prediksi memakai data yang tersedia.")
    if n < 3:
        warnings.append("Histori kurang dari 3 minggu: prediksi kurang andal.")

    return DayForecast(
        target_date=target, weekday=WEEKDAYS[target.weekday()], metric=metric, source=source,
        model=MODEL_NAME, peak=peak, busy_windows=busy_windows(levels, values), hours=hours,
        data_quality=DataQuality(
            weeks_requested=weeks, weeks_used=n, confidence=confidence,
            history_dates=[p.day for p in valid], skipped_closed_dates=closed, missing_dates=missing),
        accuracy=backtest(valid, cfg, metric, smooth=smooth) if n > cfg.min_backtest_train else None,
        warnings=warnings,
    )
