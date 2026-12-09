"""Klien async untuk API kafe Wadah Berkumpul (login admin otomatis)."""
from __future__ import annotations

import asyncio
from datetime import date
from typing import Any

import httpx

from .config import Settings


class CafeApiError(Exception):
    def __init__(self, message: str, status_code: int = 502) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code


class CafeClient:
    def __init__(self, settings: Settings, http: httpx.AsyncClient | None = None) -> None:
        self._settings = settings
        self._owns_http = http is None
        self._http = http or httpx.AsyncClient(
            base_url=settings.cafe_api_base_url.rstrip("/") + "/",
            timeout=settings.http_timeout,
        )
        self._token: str | None = None
        self._login_lock = asyncio.Lock()
        self._sem = asyncio.Semaphore(settings.concurrency)

    async def aclose(self) -> None:
        if self._owns_http:
            await self._http.aclose()

    # ---------- internal ----------
    @staticmethod
    def _unwrap(resp: httpx.Response) -> Any:
        try:
            body = resp.json()
        except ValueError as exc:
            raise CafeApiError(f"Respons API kafe bukan JSON (HTTP {resp.status_code}).") from exc
        if resp.status_code >= 400 or not isinstance(body, dict) or body.get("status") != "success":
            message = body.get("message") if isinstance(body, dict) else None
            raise CafeApiError(f"API kafe menolak request (HTTP {resp.status_code}): {message or 'tanpa pesan'}")
        return body.get("data")

    async def _login(self) -> str:
        s = self._settings
        if not s.cafe_admin_id or not s.cafe_admin_pin:
            raise CafeApiError("CAFE_ADMIN_ID / CAFE_ADMIN_PIN belum diatur di server.", 500)
        try:
            resp = await self._http.post(
                "auth/admin-login", json={"staff_id": s.cafe_admin_id, "pin": s.cafe_admin_pin}
            )
        except httpx.HTTPError as exc:
            raise CafeApiError(f"Gagal menghubungi API kafe ({type(exc).__name__}).") from exc
        data = self._unwrap(resp)
        token = data.get("token") if isinstance(data, dict) else None
        if not token:
            raise CafeApiError("Login admin berhasil tetapi token tidak ditemukan.")
        return token

    async def _ensure_token(self) -> str:
        token = self._token
        if token is None:
            async with self._login_lock:
                if self._token is None:
                    self._token = await self._login()
                token = self._token
        return token

    async def _get(self, path: str, params: dict[str, str] | None = None) -> Any:
        for attempt in range(2):
            token = await self._ensure_token()
            try:
                async with self._sem:
                    resp = await self._http.get(
                        path, params=params, headers={"Authorization": f"Bearer {token}"}
                    )
            except httpx.HTTPError as exc:
                raise CafeApiError(f"Gagal menghubungi API kafe ({type(exc).__name__}).") from exc
            if resp.status_code == 401 and attempt == 0:
                if self._token == token:  # token kedaluwarsa -> login ulang sekali
                    self._token = None
                continue
            return self._unwrap(resp)
        raise CafeApiError("Token ditolak API kafe setelah login ulang.")  # pragma: no cover

    # ---------- endpoint ----------
    async def get_hourly(self, day: date) -> dict:
        """GET /dashboard/hourly - 24 jam: transactions, sales, cups (khusus admin)."""
        return await self._get("dashboard/hourly", {"date": day.isoformat()})

    async def get_transactions(self, day: date, status: str = "SELESAI") -> list[dict]:
        """GET /transactions - dipakai sebagai sumber cadangan."""
        return await self._get("transactions", {"date": day.isoformat(), "status": status})
