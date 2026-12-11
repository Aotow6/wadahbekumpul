from __future__ import annotations

import os
from dataclasses import dataclass

from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    cafe_api_base_url: str = "https://wadahbekumpul.vercel.app/api/v1"
    cafe_admin_id: int | None = None
    cafe_admin_pin: str | None = None
    database_url: str | None = None
    chatbot_local_api_key: str | None = None
    timezone: str = "Asia/Makassar"
    http_timeout: float = 20.0
    max_context_days: int = 180
    cafe_concurrency: int = 8

    @classmethod
    def from_env(cls) -> Settings:
        admin_id = os.getenv("CAFE_ADMIN_ID")
        max_context_days = int(os.getenv("MAX_CONTEXT_DAYS", cls.max_context_days))
        return cls(
            cafe_api_base_url=os.getenv("CAFE_API_BASE_URL", cls.cafe_api_base_url),
            cafe_admin_id=int(admin_id) if admin_id else None,
            cafe_admin_pin=os.getenv("CAFE_ADMIN_PIN") or None,
            database_url=os.getenv("DATABASE_URL") or None,
            chatbot_local_api_key=os.getenv("CHATBOT_LOCAL_API_KEY") or None,
            timezone=os.getenv("TIMEZONE", cls.timezone),
            http_timeout=float(os.getenv("HTTP_TIMEOUT", cls.http_timeout)),
            max_context_days=min(max_context_days, 180),
            cafe_concurrency=int(os.getenv("CAFE_CONCURRENCY", cls.cafe_concurrency)),
        )
