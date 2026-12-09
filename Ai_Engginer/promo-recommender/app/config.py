"""Konfigurasi aplikasi. Dibaca dari environment variable (atau file .env)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class PromoConfig:
    """Aturan pemberian diskon."""

    min_nominal: int = 2000          # diskon nominal terkecil (Rp)
    max_nominal: int = 3000          # diskon nominal terbesar (Rp)
    min_percent: int = 10            # diskon persen terkecil
    max_percent: int = 20            # diskon persen terbesar
    nominal_max_price: int = 25000   # mode auto: harga <= ini -> nominal, di atasnya -> persen
    price_step: int = 500            # harga promo dibulatkan ke kelipatan ini
    min_margin: float = 0.30         # margin minimal setelah diskon (jika HPP diketahui)
    max_discount_share: float = 0.30  # diskon maksimal sebagai porsi harga normal

    def __post_init__(self) -> None:
        if not 0 < self.min_nominal <= self.max_nominal:
            raise ValueError("min_nominal harus > 0 dan <= max_nominal")
        if not 0 < self.min_percent <= self.max_percent < 100:
            raise ValueError("min_percent harus > 0 dan <= max_percent (< 100)")
        if self.price_step <= 0:
            raise ValueError("price_step harus > 0")
        if not 0 <= self.min_margin < 1:
            raise ValueError("min_margin harus di antara 0 dan 1")
        if not 0 < self.max_discount_share <= 1:
            raise ValueError("max_discount_share harus di antara 0 dan 1")


def _int(name: str, default: int) -> int:
    raw = os.getenv(name)
    return int(raw) if raw not in (None, "") else default


def _float(name: str, default: float) -> float:
    raw = os.getenv(name)
    return float(raw) if raw not in (None, "") else default


@dataclass(frozen=True)
class Settings:
    cafe_api_base_url: str = "https://wadahbekumpul.vercel.app/api/v1"
    cafe_admin_id: int | None = None
    cafe_admin_pin: str | None = None
    promo_api_key: str | None = None
    timezone: str = "Asia/Makassar"   # WITA, sesuai dokumentasi API kafe
    concurrency: int = 8              # maks request paralel ke API kafe
    http_timeout: float = 15.0
    detail_cache_size: int = 5000     # jumlah detail transaksi yang di-cache
    promo: PromoConfig = field(default_factory=PromoConfig)

    @classmethod
    def from_env(cls) -> "Settings":
        admin_id = os.getenv("CAFE_ADMIN_ID")
        return cls(
            cafe_api_base_url=os.getenv("CAFE_API_BASE_URL", cls.cafe_api_base_url),
            cafe_admin_id=int(admin_id) if admin_id else None,
            cafe_admin_pin=os.getenv("CAFE_ADMIN_PIN") or None,
            promo_api_key=os.getenv("PROMO_API_KEY") or None,
            timezone=os.getenv("TIMEZONE", cls.timezone),
            concurrency=_int("CONCURRENCY", cls.concurrency),
            http_timeout=_float("HTTP_TIMEOUT", cls.http_timeout),
            detail_cache_size=_int("DETAIL_CACHE_SIZE", cls.detail_cache_size),
            promo=PromoConfig(
                min_nominal=_int("PROMO_MIN_NOMINAL", PromoConfig.min_nominal),
                max_nominal=_int("PROMO_MAX_NOMINAL", PromoConfig.max_nominal),
                min_percent=_int("PROMO_MIN_PERCENT", PromoConfig.min_percent),
                max_percent=_int("PROMO_MAX_PERCENT", PromoConfig.max_percent),
                nominal_max_price=_int("PROMO_NOMINAL_MAX_PRICE", PromoConfig.nominal_max_price),
                price_step=_int("PROMO_PRICE_STEP", PromoConfig.price_step),
                min_margin=_float("PROMO_MIN_MARGIN", PromoConfig.min_margin),
                max_discount_share=_float("PROMO_MAX_DISCOUNT_SHARE", PromoConfig.max_discount_share),
            ),
        )


@lru_cache
def get_settings() -> Settings:
    return Settings.from_env()
