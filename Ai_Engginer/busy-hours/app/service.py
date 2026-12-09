"""Orkestrasi: ambil data per jam dari API kafe (dengan cache), lalu jalankan model."""
from __future__ import annotations

import asyncio
import time
from collections import OrderedDict
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from .client import CafeApiError, CafeClient
from .config import Settings
from .forecast import InvalidRequestError, InsufficientDataError, build_forecast, history_dates
from .gemini import GeminiApiError, GeminiClient
from .models import DayForecast, DayProfile, Metric, SkippedDay, Source, WeekForecast

MAX_DAYS_AHEAD = 30
CACHE_MAX = 4096


def _parse_dt(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


class ForecastService:
    def __init__(
        self,
        client: CafeClient,
        settings: Settings,
        gemini: GeminiClient | None = None,
    ) -> None:
        self._client = client
        self._s = settings
        self._gemini = gemini
        self._tz = ZoneInfo(settings.timezone)
        self._cache: OrderedDict[tuple[date, str], tuple[float, DayProfile]] = OrderedDict()

    def _require_gemini(self) -> GeminiClient:
        if self._gemini is None or not self._gemini.is_configured:
            raise GeminiApiError(
                "Gemini belum dikonfigurasi. Tambahkan GEMINI_API_KEY di .env server.",
                503,
            )
        return self._gemini

    # ---------- pengambilan data ----------
    def today(self) -> date:
        return datetime.now(self._tz).date()

    async def _fetch(self, day: date, source: Source) -> DayProfile:
        tx, cups, sales = [0.0] * 24, [0.0] * 24, [0.0] * 24
        if source == "hourly":
            data = await self._client.get_hourly(day)
            for row in (data or {}).get("hours", []):
                h = int(row["hour"])
                if 0 <= h < 24:
                    tx[h] = float(row.get("transactions", 0))
                    cups[h] = float(row.get("cups", 0))
                    sales[h] = float(row.get("sales", 0))
        else:  # sumber cadangan: kelompokkan sendiri dari daftar transaksi
            for t in await self._client.get_transactions(day):
                if t.get("status", "SELESAI") != "SELESAI":
                    continue
                when = _parse_dt(t.get("occurred_at"))
                if when is None:
                    continue
                h = when.astimezone(self._tz).hour
                tx[h] += 1
                cups[h] += float(t.get("cups", 0))
                sales[h] += float(t.get("total_amount", 0))
        return DayProfile(day=day, transactions=tuple(tx), cups=tuple(cups), sales=tuple(sales))

    async def _profile(self, day: date, source: Source, today: date) -> DayProfile:
        key = (day, source)
        hit = self._cache.get(key)
        if hit and time.monotonic() - hit[0] < self._s.forecast.cache_ttl:
            self._cache.move_to_end(key)
            return hit[1]
        profile = await self._fetch(day, source)
        if day < today:  # hari berjalan belum final -> jangan di-cache
            self._cache[key] = (time.monotonic(), profile)
            while len(self._cache) > CACHE_MAX:
                self._cache.popitem(last=False)
        return profile

    async def _profiles(self, days: list[date], source: Source, today: date) -> dict[date, DayProfile]:
        results = await asyncio.gather(*(self._profile(d, source, today) for d in days),
                                       return_exceptions=True)
        profiles: dict[date, DayProfile] = {}
        first_error: CafeApiError | None = None
        for d, r in zip(days, results):
            if isinstance(r, CafeApiError):
                first_error = first_error or r
            elif isinstance(r, BaseException):
                raise r
            else:
                profiles[d] = r
        if days and not profiles and first_error:
            raise first_error
        return profiles

    def _check_target(self, target: date, today: date) -> None:
        if target > today + timedelta(days=MAX_DAYS_AHEAD):
            raise InvalidRequestError(f"Tanggal prediksi maksimal {MAX_DAYS_AHEAD} hari ke depan.")

    # ---------- API ----------
    async def forecast(self, *, target: date | None, weeks: int, metric: Metric,
                       source: Source, smooth: bool, ai: bool = False) -> DayForecast:
        gemini = self._require_gemini() if ai else None
        today = self.today()
        target = target or today
        self._check_target(target, today)
        profiles = await self._profiles(history_dates(target, today, weeks), source, today)
        result = build_forecast(target, today, profiles, self._s.forecast, weeks=weeks,
                                metric=metric, smooth=smooth, source=source)
        if gemini:
            result.ai_insight, result.ai_sources = await gemini.explain_day(result)
        return result

    async def forecast_week(self, *, start: date | None, days: int, weeks: int, metric: Metric,
                            source: Source, smooth: bool, ai: bool = False) -> WeekForecast:
        gemini = self._require_gemini() if ai else None
        today = self.today()
        start = start or today
        targets = [start + timedelta(days=i) for i in range(days)]
        for t in targets:
            self._check_target(t, today)
        needed = sorted({d for t in targets for d in history_dates(t, today, weeks)})
        profiles = await self._profiles(needed, source, today)  # satu kali ambil untuk semua hari
        forecasts: list[DayForecast] = []
        skipped: list[SkippedDay] = []
        for t in targets:
            try:
                forecasts.append(build_forecast(t, today, profiles, self._s.forecast, weeks=weeks,
                                                metric=metric, smooth=smooth, source=source))
            except InsufficientDataError as exc:
                skipped.append(SkippedDay(target_date=t, reason=str(exc)))
        result = WeekForecast(start=start, days=days, metric=metric, source=source,
                              forecasts=forecasts, skipped=skipped)
        if gemini:
            result.ai_insight, result.ai_sources = await gemini.explain_week(result)
        return result
