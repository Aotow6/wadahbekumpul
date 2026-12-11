"""API Rekomendasi Promo - Wadah Berkumpul.

Format respons mengikuti konvensi API kafe:
  sukses : {"status": "success", "data": ...}
  gagal  : {"status": "fail" | "error", "message": "..."}
"""
from __future__ import annotations

import logging
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from .client import CafeApiError, CafeClient
from .config import Settings, get_settings
from .models import RecommendationReport, SalesRankingReport
from .sales import SalesCollector
from .service import PromoService

log = logging.getLogger("promo")


class RecommendationResponse(BaseModel):
    status: Literal["success"] = "success"
    data: RecommendationReport


class RankingResponse(BaseModel):
    status: Literal["success"] = "success"
    data: SalesRankingReport


def _fail(code: int, message: str, status: str = "fail") -> JSONResponse:
    return JSONResponse(status_code=code, content={"status": status, "message": message})


def create_app(client: CafeClient | None = None, settings: Settings | None = None) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cafe = client or CafeClient(cfg)
        app.state.settings = cfg
        app.state.service = PromoService(cafe, SalesCollector(cafe, cfg.detail_cache_size), cfg)
        if not cfg.promo_api_key:
            log.warning("PROMO_API_KEY kosong: API promo terbuka tanpa autentikasi.")
        try:
            yield
        finally:
            if client is None:
                await cafe.aclose()

    app = FastAPI(
        title="API Rekomendasi Promo - Wadah Berkumpul",
        version="1.0.0",
        description="Merekomendasikan diskon untuk menu yang paling sedikit terjual.",
        lifespan=lifespan,
    )

    # ---------- penanganan error (sesuai konvensi API kafe) ----------
    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        msg = "; ".join(f"{'.'.join(map(str, e['loc'][1:]))}: {e['msg']}" for e in exc.errors())
        return _fail(400, f"Input tidak valid - {msg}")

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        return _fail(exc.status_code, str(exc.detail))

    @app.exception_handler(CafeApiError)
    async def _cafe(_: Request, exc: CafeApiError):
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

    def service(request: Request) -> PromoService:
        return request.app.state.service

    def parse_categories(raw: str | None) -> set[str]:
        return {c.strip().lower() for c in (raw or "").split(",") if c.strip()}

    def validate_history_days(days: int) -> int:
        if days not in (14, 60, 180):
            raise HTTPException(status_code=400, detail="days harus bernilai 14, 60, atau 180.")
        return days

    # ---------- rute ----------
    @app.get("/health", tags=["Sistem"])
    async def health():
        return {"status": "ok", "waktu": datetime.now(timezone.utc).isoformat()}

    @app.get("/", include_in_schema=False)
    async def dashboard():
        return FileResponse(Path(__file__).parent / "static" / "index.html")

    router = APIRouter(prefix="/api/v1/promos", tags=["Promo"], dependencies=[Depends(require_api_key)])

    @router.get("/recommendations", response_model=RecommendationResponse,
                summary="Rekomendasi promo untuk menu paling sedikit terjual")
    async def get_recommendations(
        svc: PromoService = Depends(service),
        days: int = Query(14, description="14 hari, 60 hari, atau 180 hari"),
        as_of: date | None = Query(None, description="Tanggal acuan YYYY-MM-DD; bawaan hari ini"),
        top_n: int = Query(5, ge=1, le=20, description="Jumlah menu yang direkomendasikan"),
        mode: Literal["auto", "nominal", "percent"] = Query("auto", description="Jenis diskon"),
        source: Literal["detail", "summary"] = Query("summary", description="summary = cepat; detail = panggilan per transaksi"),
        exclude_categories: str | None = Query(None, description="Kategori yang dikecualikan, pisahkan koma"),
    ):
        days = validate_history_days(days)
        report = await svc.recommendations(
            days=days, as_of=as_of, top_n=top_n, mode=mode, source=source,
            exclude_categories=parse_categories(exclude_categories),
        )
        return {"status": "success", "data": report}

    @router.get("/sales-ranking", response_model=RankingResponse,
                summary="Peringkat penjualan menu (terlambat -> terlaris)")
    async def get_sales_ranking(
        svc: PromoService = Depends(service),
        days: int = Query(14),
        as_of: date | None = Query(None),
        source: Literal["detail", "summary"] = Query("summary"),
        exclude_categories: str | None = Query(None),
    ):
        days = validate_history_days(days)
        report = await svc.sales_ranking(
            days=days, as_of=as_of, source=source, exclude_categories=parse_categories(exclude_categories)
        )
        return {"status": "success", "data": report}

    app.include_router(router)
    return app


app = create_app()
