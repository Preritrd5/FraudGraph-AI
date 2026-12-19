"""Pydantic schemas for authenticated user profiles and preferences."""

from datetime import datetime
from typing import Literal
from uuid import UUID
from pydantic import BaseModel, Field


class UserProfileResponse(BaseModel):
    id: UUID
    email: str
    display_name: str
    created_at: datetime
    updated_at: datetime


class UserProfileUpdate(BaseModel):
    display_name: str = Field(..., min_length=1, max_length=120)


class UserPreferencesResponse(BaseModel):
    user_id: UUID
    theme: Literal["obsidian", "arctic"]
    reduced_motion: bool
    default_graph_mode: Literal["2d", "3d"]
    graph_node_cap: int = Field(..., ge=50, le=1500)
    updated_at: datetime


class UserPreferencesUpdate(BaseModel):
    theme: Literal["obsidian", "arctic"] | None = None
    reduced_motion: bool | None = None
    default_graph_mode: Literal["2d", "3d"] | None = None
    graph_node_cap: int | None = Field(default=None, ge=50, le=1500)
