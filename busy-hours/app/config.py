"""Konfigurasi aplikasi. Dibaca dari environment variable (atau file .env)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class ForecastConfig:
    half_life_weeks: float = 4.0     # bobot separuh tiap N minggu ke belakang
    smooth_alpha: float = 0.5        # bobot tetangga pada perataan (0 = tanpa perataan)
    hampel_k: float = 3.0            # ambang pencilan (kelipatan MAD)
    min_open_share: float = 0.2      # jam dianggap buka bila ada transaksi di >= 20% hari histori
    quiet_ratio: float = 0.6         # rasio terhadap rata-rata jam buka
    busy_ratio: float = 1.2
    very_busy_ratio: float = 1.6
    open_hour: int | None = None     # opsional: paksa jam buka
    close_hour: int | None = None    # opsional: paksa jam tutup (tidak termasuk)
    top_n_peak: int = 3
    min_backtest_train: int = 3      # minimal minggu latih untuk satu uji mundur
    cache_ttl: int = 3600            # detik; hanya untuk hari yang sudah lewat

    def __post_init__(self) -> None:
        if self.half_life_weeks <= 0:
            raise ValueError("half_life_weeks harus > 0")
        if not 0 <= self.smooth_alpha <= 1:
            raise ValueError("smooth_alpha harus di antara 0 dan 1")
        if not 0 < self.quiet_ratio < self.busy_ratio < self.very_busy_ratio:
            raise ValueError("Harus: 0 < quiet_ratio < busy_ratio < very_busy_ratio")
        if (self.open_hour is None) != (self.close_hour is None):
            raise ValueError("OPEN_HOUR dan CLOSE_HOUR harus diisi bersamaan")
        if self.open_hour is not None and not 0 <= self.open_hour < self.close_hour <= 24:
            raise ValueError("Wajib 0 <= OPEN_HOUR < CLOSE_HOUR <= 24")


def _int(name: str, default: int) -> int:
    raw = os.getenv(name)
    return int(raw) if raw not in (None, "") else default


def _float(name: str, default: float) -> float:
    raw = os.getenv(name)
    return float(raw) if raw not in (None, "") else default


def _opt_int(name: str) -> int | None:
    raw = os.getenv(name)
    return int(raw) if raw not in (None, "") else None


@dataclass(frozen=True)
class Settings:
    cafe_api_base_url: str = "https://wadahbekumpul.vercel.app/api/v1"
    cafe_admin_id: int | None = None
    cafe_admin_pin: str | None = None
    promo_api_key: str | None = None   # nama variabel dipertahankan agar seragam dengan API promo
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    timezone: str = "Asia/Makassar"    # WITA, sesuai dokumentasi API kafe
    concurrency: int = 8
    http_timeout: float = 15.0
    forecast: ForecastConfig = field(default_factory=ForecastConfig)

    @classmethod
    def from_env(cls) -> "Settings":
        admin_id = os.getenv("CAFE_ADMIN_ID")
        d = ForecastConfig
        return cls(
            cafe_api_base_url=os.getenv("CAFE_API_BASE_URL", cls.cafe_api_base_url),
            cafe_admin_id=int(admin_id) if admin_id else None,
            cafe_admin_pin=os.getenv("CAFE_ADMIN_PIN") or None,
            promo_api_key=os.getenv("PROMO_API_KEY") or None,
            gemini_api_key=os.getenv("GEMINI_API_KEY") or None,
            gemini_model=os.getenv("GEMINI_MODEL") or cls.gemini_model,
            timezone=os.getenv("TIMEZONE", cls.timezone),
            concurrency=_int("CONCURRENCY", cls.concurrency),
            http_timeout=_float("HTTP_TIMEOUT", cls.http_timeout),
            forecast=ForecastConfig(
                half_life_weeks=_float("FORECAST_HALF_LIFE_WEEKS", d.half_life_weeks),
                smooth_alpha=_float("FORECAST_SMOOTH_ALPHA", d.smooth_alpha),
                quiet_ratio=_float("FORECAST_QUIET_RATIO", d.quiet_ratio),
                busy_ratio=_float("FORECAST_BUSY_RATIO", d.busy_ratio),
                very_busy_ratio=_float("FORECAST_VERY_BUSY_RATIO", d.very_busy_ratio),
                open_hour=_opt_int("OPEN_HOUR"),
                close_hour=_opt_int("CLOSE_HOUR"),
                cache_ttl=_int("CACHE_TTL_SECONDS", d.cache_ttl),
            ),
        )


@lru_cache
def get_settings() -> Settings:
    return Settings.from_env()
