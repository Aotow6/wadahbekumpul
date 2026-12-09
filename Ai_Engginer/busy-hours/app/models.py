"""Model data: input internal (dataclass) dan output API (pydantic)."""
from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Literal

from pydantic import BaseModel, Field

Metric = Literal["transactions", "cups", "sales"]
Level = Literal["tutup", "sepi", "normal", "ramai", "sangat_ramai"]
Source = Literal["hourly", "transactions"]
Confidence = Literal["tinggi", "sedang", "rendah"]


# ---------- Input internal ----------
@dataclass(frozen=True)
class DayProfile:
    """Penjualan satu hari, dipecah 24 jam (WITA)."""

    day: date
    transactions: tuple[float, ...]
    cups: tuple[float, ...]
    sales: tuple[float, ...]

    @property
    def total_transactions(self) -> float:
        return sum(self.transactions)

    def series(self, metric: str) -> tuple[float, ...]:
        return getattr(self, metric)


# ---------- Output API ----------
class Expected(BaseModel):
    transactions: float
    cups: float
    sales: int


class HourForecast(BaseModel):
    hour: int
    label: str
    level: Level
    expected: Expected
    range_low: float            # batas bawah wajar (metrik terpilih)
    range_high: float           # batas atas wajar (metrik terpilih)
    load_index: float           # 1.0 = setara rata-rata jam buka hari itu


class BusyWindow(BaseModel):
    start_hour: int
    end_hour: int               # tidak termasuk
    label: str
    level: Level                # level tertinggi dalam jendela
    avg_expected: float


class Peak(BaseModel):
    hour: int | None
    label: str | None
    expected: float | None
    top_hours: list[int]


class DataQuality(BaseModel):
    weeks_requested: int
    weeks_used: int
    confidence: Confidence
    history_dates: list[date]
    skipped_closed_dates: list[date]
    missing_dates: list[date]


class Accuracy(BaseModel):
    folds: int
    wape: float                 # galat relatif model (makin kecil makin baik)
    baseline_wape: float        # galat bila hanya menyalin hari yang sama minggu lalu
    peak_hit_rate: float        # seberapa sering jam puncak tertebak (toleransi +-1 jam)


class InsightSource(BaseModel):
    title: str
    url: str


class DayForecast(BaseModel):
    target_date: date
    weekday: str
    metric: Metric
    source: Source
    model: str
    peak: Peak
    busy_windows: list[BusyWindow]
    hours: list[HourForecast]
    data_quality: DataQuality
    accuracy: Accuracy | None
    warnings: list[str]
    ai_insight: str | None = None
    ai_sources: list[InsightSource] = Field(default_factory=list)


class SkippedDay(BaseModel):
    target_date: date
    reason: str


class WeekForecast(BaseModel):
    start: date
    days: int
    metric: Metric
    source: Source
    forecasts: list[DayForecast]
    skipped: list[SkippedDay]
    ai_insight: str | None = None
    ai_sources: list[InsightSource] = Field(default_factory=list)
