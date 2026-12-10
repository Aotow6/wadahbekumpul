from __future__ import annotations

from datetime import date as Date
from typing import Literal

from pydantic import BaseModel, Field, field_validator

ExpenseCategory = Literal[
    "Bahan Baku",
    "Perlengkapan",
    "Operasional",
    "Utilitas",
    "Transportasi",
    "Promosi",
]
Unit = Literal["g", "kg", "ml", "l", "pcs", "pack", "other"]
PaymentMethod = Literal["Tunai", "QRIS", "Tidak dicatat"]


class ClassificationRequest(BaseModel):
    description: str = Field(min_length=2, max_length=300)

    @field_validator("description")
    @classmethod
    def normalize_description(cls, value: str) -> str:
        normalized = value.strip()
        if len(normalized) < 2:
            raise ValueError("Deskripsi harus berisi minimal 2 karakter.")
        return normalized


class ExpenseSuggestion(BaseModel):
    category: ExpenseCategory
    category_confidence: float = Field(ge=0, le=1)
    reason: str = Field(min_length=1, max_length=240)
    amount: int | None = Field(default=None, ge=0, le=1_000_000_000_000)
    date: Date | None = None
    material_name: str | None = Field(default=None, max_length=100)
    package_count: int | None = Field(default=None, ge=1, le=100_000)
    content_per_package: int | None = Field(default=None, ge=1, le=1_000_000_000)
    unit: Unit | None = None
    payment_method: PaymentMethod = "Tidak dicatat"


class ClassificationResponse(BaseModel):
    status: Literal["success"] = "success"
    data: ExpenseSuggestion
