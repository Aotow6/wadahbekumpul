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
    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._http = httpx.AsyncClient(
            base_url=settings.cafe_api_base_url.rstrip("/") + "/",
            timeout=settings.http_timeout,
        )
        self._token: str | None = None
        self._login_lock = asyncio.Lock()
        self._sem = asyncio.Semaphore(settings.cafe_concurrency)

    async def aclose(self) -> None:
        await self._http.aclose()

    @staticmethod
    def _unwrap(response: httpx.Response) -> Any:
        try:
            body = response.json()
        except ValueError as exc:
            raise CafeApiError("Respons API kafe bukan JSON yang valid.") from exc
        if response.status_code >= 400 or not isinstance(body, dict) or body.get("status") != "success":
            message = body.get("message") if isinstance(body, dict) else None
            raise CafeApiError(
                f"API kafe menolak request (HTTP {response.status_code}): {message or 'tanpa pesan'}"
            )
        return body.get("data")

    async def _login(self) -> str:
        settings = self._settings
        if not settings.cafe_admin_id or not settings.cafe_admin_pin:
            raise CafeApiError("CAFE_ADMIN_ID dan CAFE_ADMIN_PIN belum dikonfigurasi.", 500)
        try:
            response = await self._http.post(
                "auth/admin-login",
                json={"staff_id": settings.cafe_admin_id, "pin": settings.cafe_admin_pin},
            )
        except httpx.HTTPError as exc:
            raise CafeApiError(f"Gagal menghubungi API kafe ({type(exc).__name__}).") from exc
        data = self._unwrap(response)
        token = data.get("token") if isinstance(data, dict) else None
        if not token:
            raise CafeApiError("Login API kafe tidak mengembalikan token.")
        return token

    async def _get(self, path: str, params: dict[str, str] | None = None) -> Any:
        for attempt in range(2):
            if self._token is None:
                async with self._login_lock:
                    if self._token is None:
                        self._token = await self._login()
            token = self._token
            try:
                async with self._sem:
                    response = await self._http.get(
                        path,
                        params=params,
                        headers={"Authorization": f"Bearer {token}"},
                    )
            except httpx.HTTPError as exc:
                raise CafeApiError(f"Gagal menghubungi API kafe ({type(exc).__name__}).") from exc
            if response.status_code == 401 and attempt == 0:
                if self._token == token:
                    self._token = None
                continue
            return self._unwrap(response)
        raise CafeApiError("Token API kafe ditolak setelah login ulang.")

    async def get_menus(self) -> list[dict]:
        data = await self._get("menus")
        if not isinstance(data, list):
            raise CafeApiError("Format daftar menu dari API kafe tidak dikenali.")
        return data

    async def get_transactions(self, day: date) -> list[dict]:
        data = await self._get(
            "transactions",
            {"date": day.isoformat(), "status": "SELESAI"},
        )
        if not isinstance(data, list):
            raise CafeApiError("Format transaksi dari API kafe tidak dikenali.")
        return data
