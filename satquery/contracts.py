from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class Inspection(BaseModel):
    format: Literal["JPEG", "PNG", "WEBP"]
    width: int
    height: int
    size_bytes: int
    sha256: str


class Analysis(BaseModel):
    id: UUID
    created_at: datetime
    image: Inspection
    question: str
    answer: str
    model: str
    memories_used: int
    memory_status: Literal["disabled", "available", "unavailable"]


class Correction(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    text: str = Field(min_length=1, max_length=2000, pattern=r"^[^\x00]+$")


class Receipt(BaseModel):
    id: UUID
    memory_saved: bool
