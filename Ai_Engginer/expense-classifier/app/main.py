from __future__ import annotations

import logging
import secrets
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from .config import Settings, get_settings
from .gemini import GeminiApiError, GeminiClient
from .models import ClassificationRequest, ClassificationResponse

log = logging.getLogger("expense-classifier")


def _fail(code: int, message: str, status: str = "fail") -> JSONResponse:
    return JSONResponse(status_code=code, content={"status": status, "message": message})


def create_app(
    settings: Settings | None = None,
    gemini_client: GeminiClient | None = None,
) -> FastAPI:
    cfg = settings or get_settings()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        gemini = gemini_client or GeminiClient(cfg)
        app.state.settings = cfg
        app.state.gemini = gemini
        try:
            yield
        finally:
            if gemini_client is None:
                await gemini.aclose()

    app = FastAPI(
        title="Expense Category Classifier",
        version="1.0.0",
        description="Membuat saran kategori dan detail pengeluaran dari deskripsi menggunakan Gemini.",
        lifespan=lifespan,
    )
    web_dir = Path(__file__).parent / "web"
    app.mount("/ui", StaticFiles(directory=web_dir), name="ui")

    @app.get("/", include_in_schema=False)
    async def tester():
        return FileResponse(web_dir / "index.html")

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        message = "; ".join(error["msg"] for error in exc.errors())
        return _fail(400, f"Input tidak valid: {message}")

    @app.exception_handler(StarletteHTTPException)
    async def http_error(_: Request, exc: StarletteHTTPException):
        return _fail(exc.status_code, str(exc.detail))

    @app.exception_handler(GeminiApiError)
    async def gemini_error(_: Request, exc: GeminiApiError):
        return _fail(exc.status_code, exc.message, "error")

    @app.exception_handler(Exception)
    async def unexpected_error(_: Request, exc: Exception):
        log.exception("Kesalahan tak terduga", exc_info=exc)
        return _fail(500, "Terjadi kesalahan pada server.", "error")

    async def require_api_key(
        request: Request,
        x_api_key: str | None = Header(default=None),
    ) -> None:
        expected = request.app.state.settings.classifier_api_key
        if not expected:
            raise HTTPException(status_code=503, detail="CLASSIFIER_API_KEY belum dikonfigurasi.")
        if not secrets.compare_digest((x_api_key or "").encode(), expected.encode()):
            raise HTTPException(status_code=401, detail="API key tidak valid atau tidak dikirim.")

    @app.get("/health", tags=["Sistem"])
    async def health():
        return {"status": "ok", "waktu": datetime.now(timezone.utc).isoformat()}

    @app.post(
        "/api/v1/expenses/classify",
        response_model=ClassificationResponse,
        tags=["Pengeluaran"],
        dependencies=[Depends(require_api_key)],
        summary="Klasifikasikan deskripsi pengeluaran",
    )
    async def classify_expense(
        body: ClassificationRequest,
        request: Request,
    ):
        suggestion = await request.app.state.gemini.classify_expense(body.description.strip())
        return {"status": "success", "data": suggestion}

    return app


app = create_app()
