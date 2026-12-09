"""API Prediksi Jam Ramai - Wadah Berkumpul.

Format respons mengikuti konvensi API kafe:
  sukses : {"status": "success", "data": ...}
  gagal  : {"status": "fail" | "error", "message": "..."}
"""
from __future__ import annotations

import logging
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.responses import FileResponse
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from .client import CafeApiError, CafeClient
from .config import Settings, get_settings
from .forecast import InsufficientDataError, InvalidRequestError
from .gemini import GeminiApiError, GeminiClient
from .models import DayForecast, WeekForecast
from .service import ForecastService

log = logging.getLogger("busy-hours")


class DayResponse(BaseModel):
    status: Literal["success"] = "success"
    data: DayForecast


class WeekResponse(BaseModel):
    status: Literal["success"] = "success"
    data: WeekForecast


def _fail(code: int, message: str, status: str = "fail") -> JSONResponse:
    return JSONResponse(status_code=code, content={"status": status, "message": message})


def create_app(
    client: CafeClient | None = None,
    settings: Settings | None = None,
    gemini_client: GeminiClient | None = None,
) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cafe = client or CafeClient(cfg)
        gemini = gemini_client or GeminiClient(cfg)
        app.state.settings = cfg
        app.state.service = ForecastService(cafe, cfg, gemini)
        if not cfg.promo_api_key:
            log.warning("PROMO_API_KEY kosong: API terbuka tanpa autentikasi.")
        try:
            yield
        finally:
            if client is None:
                await cafe.aclose()
            if gemini_client is None:
                await gemini.aclose()

    app = FastAPI(
        title="API Prediksi Jam Ramai - Wadah Berkumpul",
        version="1.0.0",
        description="Memprediksi jam ramai dari pola hari yang sama pada minggu-minggu lalu.",
        lifespan=lifespan,
    )

    web_dir = Path(__file__).parent / "web"
    app.mount("/ui", StaticFiles(directory=web_dir), name="ui")

    @app.get("/", include_in_schema=False)
    async def dashboard():
        return FileResponse(web_dir / "index.html")

    # ---------- penanganan error (sesuai konvensi API kafe) ----------
    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        msg = "; ".join(f"{'.'.join(map(str, e['loc'][1:]))}: {e['msg']}" for e in exc.errors())
        return _fail(400, f"Input tidak valid - {msg}")

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        return _fail(exc.status_code, str(exc.detail))

    @app.exception_handler(InvalidRequestError)
    async def _invalid(_: Request, exc: InvalidRequestError):
        return _fail(400, str(exc))

    @app.exception_handler(InsufficientDataError)
    async def _insufficient(_: Request, exc: InsufficientDataError):
        return _fail(422, str(exc))

    @app.exception_handler(CafeApiError)
    async def _cafe(_: Request, exc: CafeApiError):
        return _fail(exc.status_code, exc.message, "error")

    @app.exception_handler(GeminiApiError)
    async def _gemini(_: Request, exc: GeminiApiError):
        return _fail(exc.status_code, exc.message, "error")

    @app.exception_handler(Exception)
    async def _unexpected(_: Request, exc: Exception):
        log.exception("Kesalahan tak terduga", exc_info=exc)
        return _fail(500, "Terjadi kesalahan pada server.", "error")

    # ---------- dependensi ----------
    async def require_api_key(request: Request, x_api_key: str | None = Header(default=None)):
        expected = request.app.state.settings.promo_api_key
        if expected and not secrets.compare_digest((x_api_key or "").encode(), expected.encode()):
            raise HTTPException(status_code=401, detail="API key tidak valid atau tidak dikirim (header X-API-Key).")

    def service(request: Request) -> ForecastService:
        return request.app.state.service

    # ---------- rute ----------
    @app.get("/health", tags=["Sistem"])
    async def health():
        return {"status": "ok", "waktu": datetime.now(timezone.utc).isoformat()}

    router = APIRouter(prefix="/api/v1/forecast", tags=["Prediksi"], dependencies=[Depends(require_api_key)])

    @router.get("/busy-hours", response_model=DayResponse, summary="Prediksi jam ramai untuk satu hari")
    async def busy_hours(
        svc: ForecastService = Depends(service),
        target: date | None = Query(None, alias="date", description="Tanggal prediksi (YYYY-MM-DD, WITA). Bawaan: hari ini"),
        weeks: int = Query(8, ge=1, le=26, description="Berapa minggu ke belakang yang dipakai"),
        metric: Literal["transactions", "cups", "sales"] = Query("transactions", description="Ukuran 'ramai'"),
        source: Literal["hourly", "transactions"] = Query("hourly", description="hourly = /dashboard/hourly (cepat); transactions = hitung dari daftar transaksi"),
        smooth: bool = Query(True, description="Ratakan antar-jam bertetangga"),
        ai: bool = Query(False, description="Tambahkan insight opsional dari Gemini"),
    ):
        data = await svc.forecast(target=target, weeks=weeks, metric=metric, source=source,
                                  smooth=smooth, ai=ai)
        return {"status": "success", "data": data}

    @router.get("/week", response_model=WeekResponse, summary="Prediksi jam ramai beberapa hari berurutan")
    async def week(
        svc: ForecastService = Depends(service),
        start: date | None = Query(None, description="Tanggal mulai (YYYY-MM-DD, WITA). Bawaan: hari ini"),
        days: int = Query(7, ge=1, le=30),
        weeks: int = Query(8, ge=1, le=26),
        metric: Literal["transactions", "cups", "sales"] = Query("transactions"),
        source: Literal["hourly", "transactions"] = Query("hourly"),
        smooth: bool = Query(True),
        ai: bool = Query(False, description="Tambahkan ringkasan opsional dari Gemini"),
    ):
        data = await svc.forecast_week(start=start, days=days, weeks=weeks, metric=metric,
                                       source=source, smooth=smooth, ai=ai)
        return {"status": "success", "data": data}

    app.include_router(router)
    return app


app = create_app()
