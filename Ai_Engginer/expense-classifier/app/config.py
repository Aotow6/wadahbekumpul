from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    classifier_api_key: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    http_timeout: float = 20.0
    timezone: str = "Asia/Makassar"

    @classmethod
    def from_env(cls) -> Settings:
        return cls(
            classifier_api_key=os.getenv("CLASSIFIER_API_KEY") or None,
            gemini_api_key=os.getenv("GEMINI_API_KEY") or None,
            gemini_model=os.getenv("GEMINI_MODEL") or cls.gemini_model,
            http_timeout=float(os.getenv("HTTP_TIMEOUT", cls.http_timeout)),
            timezone=os.getenv("TIMEZONE", cls.timezone),
        )


@lru_cache
def get_settings() -> Settings:
    return Settings.from_env()
