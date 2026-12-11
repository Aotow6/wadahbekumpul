from __future__ import annotations

import secrets
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from .cafe import CafeApiError, CafeClient
from .config import Settings
from .model import LocalIntentModel
from .neon import NeonApiError, NeonClient
from .service import LocalChatService


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)
    days: int = Field(default=180, ge=1, le=180)
    as_of: date | None = None


class ChatResponse(BaseModel):
    answer: str = Field(min_length=1)
    intent: Literal["tanya_produk", "pemesanan", "keluhan", "lainnya"]
    confidence: float = Field(ge=0.0, le=1.0)
    alasan: str = Field(min_length=1)
    rute: Literal["rag", "alur_pemesanan", "pemilik_usaha", "fallback"]
    data_period: dict[str, str | int | None] | None = None


def create_app(
    model: LocalIntentModel | None = None,
    settings: Settings | None = None,
    cafe_client: CafeClient | None = None,
) -> FastAPI:
    cfg = settings or Settings.from_env()
    local_model = model or LocalIntentModel()
    cafe = cafe_client or (NeonClient(cfg) if cfg.database_url else CafeClient(cfg))

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.settings = cfg
        app.state.chat_service = LocalChatService(local_model, cafe, cfg)
        try:
            yield
        finally:
            if cafe_client is None:
                await cafe.aclose()

    app = FastAPI(
        title="Chatbot Lokal Wadah Berkumpul",
        version="1.0.0",
        description="Chatbot berbasis model intent lokal dengan data kafe hingga 6 bulan.",
        lifespan=lifespan,
    )
    app.state.model = local_model
    app.state.api_key = cfg.chatbot_local_api_key

    web_dir = Path(__file__).parent / "web"
    app.mount("/ui", StaticFiles(directory=web_dir), name="ui")

    @app.get("/", include_in_schema=False)
    async def dashboard() -> FileResponse:
        return FileResponse(web_dir / "index.html")

    @app.get("/health", tags=["Sistem"])
    async def health() -> dict[str, str]:
        return {"status": "ok", "waktu": datetime.now(timezone.utc).isoformat()}

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
        message = "; ".join(error["msg"] for error in exc.errors())
        return JSONResponse(
            status_code=400,
            content={"message": f"Input tidak valid: {message}"},
        )

    async def require_api_key(
        request: Request,
        x_api_key: str | None = Header(default=None),
    ) -> None:
        expected = request.app.state.api_key
        if expected and not secrets.compare_digest((x_api_key or "").encode(), expected.encode()):
            raise HTTPException(status_code=401, detail="API key tidak valid atau tidak dikirim.")

    @app.post(
        "/api/v1/chat",
        response_model=ChatResponse,
        response_model_exclude_none=True,
        dependencies=[Depends(require_api_key)],
        tags=["Chatbot"],
    )
    async def chat(body: ChatRequest, request: Request) -> dict[str, object]:
        if body.days > request.app.state.settings.max_context_days:
            raise HTTPException(
                status_code=400,
                detail=f"Rentang data maksimal {request.app.state.settings.max_context_days} hari.",
            )
        return await request.app.state.chat_service.reply(
            body.question,
            body.days,
            body.as_of,
        )

    @app.exception_handler(CafeApiError)
    async def cafe_error(_: Request, exc: CafeApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"message": exc.message})

    @app.exception_handler(Exception)
    async def unexpected_error(_: Request, exc: Exception) -> JSONResponse:
        if isinstance(exc, HTTPException):
            return JSONResponse(status_code=exc.status_code, content={"message": exc.detail})
        return JSONResponse(
            status_code=500,
            content={"message": "Terjadi kesalahan pada server."},
        )

    @app.exception_handler(NeonApiError)
    async def neon_error(_: Request, exc: NeonApiError) -> JSONResponse:
        return JSONResponse(status_code=exc.status_code, content={"message": exc.message})

    return app


app = create_app()
