from __future__ import annotations

import logging
import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, Field
from pathlib import Path
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .cafe import CafeApiError, CafeClient
from .config import Settings, get_settings
from .gemini import GeminiApiError, GeminiClient
from .neon import NeonApiError, NeonClient
from .service import ChatService

log = logging.getLogger("cafe-chatbot")


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    days: int = Field(default=180, ge=1, le=180)
    as_of: date | None = None
    history: list[HistoryTurn] | None = None


class ChatResponse(BaseModel):
    answer: str = Field(min_length=1)
    intent: Literal["tanya_produk", "pemesanan", "keluhan", "lainnya"]
    confidence: float = Field(ge=0.0, le=1.0)
    alasan: str = Field(min_length=1)
    rute: Literal["rag", "alur_pemesanan", "pemilik_usaha", "fallback"]
    source: Literal["gemini", "fallback", "local"]
    warning: str | None = None
    data_period: dict[str, str | int | None]


def _fail(code: int, message: str, status: str = "fail") -> JSONResponse:
    return JSONResponse(status_code=code, content={"status": status, "message": message})


def create_app(
    settings: Settings | None = None,
    cafe_client: CafeClient | None = None,
    gemini_client: GeminiClient | None = None,
) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        cafe = cafe_client or (NeonClient(cfg) if cfg.database_url else CafeClient(cfg))
        gemini = gemini_client or GeminiClient(cfg)
        app.state.settings = cfg
        app.state.chat_service = ChatService(cafe, gemini, cfg)
        try:
            yield
        finally:
            if cafe_client is None:
                await cafe.aclose()
            if gemini_client is None:
                await gemini.aclose()

    app = FastAPI(
        title="Chatbot Data Kafe",
        version="1.0.0",
        description="Chatbot berbasis data menu dan transaksi dari API kafe dengan Google Gemini.",
        lifespan=lifespan,
    )

    web_dir = Path(__file__).parent / "web"
    app.mount("/ui", StaticFiles(directory=web_dir), name="ui")

    @app.get("/", include_in_schema=False)
    async def dashboard():
        return FileResponse(web_dir / "index.html")

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        message = "; ".join(error["msg"] for error in exc.errors())
        return _fail(400, f"Input tidak valid: {message}")

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException):
        return _fail(exc.status_code, str(exc.detail))

    @app.exception_handler(CafeApiError)
    async def cafe_error(_: Request, exc: CafeApiError):
        return _fail(exc.status_code, exc.message, "error")

    @app.exception_handler(GeminiApiError)
    async def gemini_error(_: Request, exc: GeminiApiError):
        return _fail(exc.status_code, exc.message, "error")

    @app.exception_handler(NeonApiError)
    async def neon_error(_: Request, exc: NeonApiError):
        return _fail(exc.status_code, exc.message, "error")

    @app.exception_handler(Exception)
    async def unexpected_error(_: Request, exc: Exception):
        log.exception("Kesalahan tak terduga", exc_info=exc)
        return _fail(500, "Terjadi kesalahan pada server.", "error")

    async def require_api_key(
        request: Request,
        x_api_key: str | None = Header(default=None),
    ) -> None:
        expected = request.app.state.settings.chatbot_api_key
        if not expected:
            raise HTTPException(status_code=503, detail="CHATBOT_API_KEY belum dikonfigurasi.")
        if not secrets.compare_digest((x_api_key or "").encode(), expected.encode()):
            raise HTTPException(status_code=401, detail="API key tidak valid atau tidak dikirim.")

    @app.get("/health", tags=["Sistem"])
    async def health():
        return {"status": "ok", "waktu": datetime.now(timezone.utc).isoformat()}

    @app.post(
        "/api/v1/chat",
        response_model=ChatResponse,
        response_model_exclude_none=True,
        tags=["Chatbot"],
        dependencies=[Depends(require_api_key)],
        summary="Tanya chatbot berbasis data kafe",
    )
    async def chat(
        body: ChatRequest,
        request: Request,
    ):
        if body.days > request.app.state.settings.max_context_days:
            raise HTTPException(
                status_code=400,
                detail=f"Rentang data maksimal {request.app.state.settings.max_context_days} hari.",
            )
        return await request.app.state.chat_service.assist(
            body.question,
            body.days,
            body.as_of,
            [turn.model_dump() for turn in body.history] if body.history else None,
        )

    return app


app = create_app()
