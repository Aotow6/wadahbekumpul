"""Model data: input internal (dataclass) dan output API (pydantic)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel


# ---------- Input internal ----------
@dataclass(frozen=True)
class Menu:
    id: int
    name: str
    category: str | None
    price: int
    hpp: float | None = None  # None bila resep belum lengkap


@dataclass
class MenuSales:
    menu_id: int
    units: int = 0
    revenue: int = 0
    last_sold_at: datetime | None = None


# ---------- Output API ----------
class Discount(BaseModel):
    type: Literal["nominal", "percent"]
    value: int              # rupiah bila nominal, persen bila percent
    amount_rp: int          # potongan sebenarnya dalam rupiah
    effective_percent: float


class Recommendation(BaseModel):
    rank: int               # 1 = paling sedikit terjual
    menu_id: int
    name: str
    category: str | None
    units_sold: int
    revenue: int
    last_sold_at: datetime | None
    original_price: int
    promo_price: int
    discount: Discount
    margin_checked: bool    # False bila HPP tidak diketahui
    promo_margin_pct: float | None
    capped: bool            # diskon dipangkas oleh batas aman
    reason: str


class SkippedMenu(BaseModel):
    menu_id: int
    name: str
    units_sold: int
    reason: str


class Period(BaseModel):
    start: date
    end: date
    days: int


class RecommendationReport(BaseModel):
    generated_at: datetime
    period: Period
    source: Literal["detail", "summary"]
    mode: Literal["auto", "nominal", "percent"]
    recommendations: list[Recommendation]
    skipped: list[SkippedMenu]
    warnings: list[str]


class RankingRow(BaseModel):
    rank: int
    menu_id: int
    name: str
    category: str | None
    price: int
    units_sold: int
    revenue: int
    last_sold_at: datetime | None


class SalesRankingReport(BaseModel):
    generated_at: datetime
    period: Period
    source: Literal["detail", "summary"]
    ranking: list[RankingRow]
    warnings: list[str]
