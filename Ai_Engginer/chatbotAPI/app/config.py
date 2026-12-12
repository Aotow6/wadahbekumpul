from __future__ import annotations

import os
from dataclasses import dataclass
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    cafe_api_base_url: str = "https://wadahbekumpul.vercel.app/api/v1"
    business_name: str = "Wadah Bekumpul"
    cafe_admin_id: int | None = None
    cafe_admin_pin: str | None = None
    database_url: str | None = None
    chatbot_api_key: str | None = None
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    timezone: str = "Asia/Makassar"
    http_timeout: float = 20.0
    max_context_days: int = 180
    cafe_concurrency: int = 8
    local_answer_cache_ttl: int = 300

    @classmethod
    def from_env(cls) -> Settings:
        admin_id = os.getenv("CAFE_ADMIN_ID")
        return cls(
            cafe_api_base_url=os.getenv("CAFE_API_BASE_URL", cls.cafe_api_base_url),
            business_name=os.getenv("BUSINESS_NAME", cls.business_name),
            cafe_admin_id=int(admin_id) if admin_id else None,
            cafe_admin_pin=os.getenv("CAFE_ADMIN_PIN") or None,
            database_url=os.getenv("DATABASE_URL") or None,
            chatbot_api_key=os.getenv("CHATBOT_API_KEY") or None,
            gemini_api_key=os.getenv("GEMINI_API_KEY") or None,
            gemini_model=os.getenv("GEMINI_MODEL") or cls.gemini_model,
            timezone=os.getenv("TIMEZONE", cls.timezone),
            http_timeout=float(os.getenv("HTTP_TIMEOUT", cls.http_timeout)),
            max_context_days=int(os.getenv("MAX_CONTEXT_DAYS", cls.max_context_days)),
            cafe_concurrency=int(os.getenv("CAFE_CONCURRENCY", cls.cafe_concurrency)),
            local_answer_cache_ttl=int(
                os.getenv(
                    "LOCAL_ANSWER_CACHE_TTL",
                    cls.local_answer_cache_ttl,
                )
            ),
        )


@lru_cache
def get_settings() -> Settings:
    return Settings.from_env()
