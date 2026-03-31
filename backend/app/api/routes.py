from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.models.schemas import (
    DetectionRequest,
    DetectionResult,
    ProviderResponse,
    ProviderTestRequest,
    ProviderTestResult,
    ProviderUpsertRequest,
    RevisionRequest,
    RevisionResult,
    StrategyRequest,
    StrategyResponse,
)
from app.providers.openai_compatible import ProviderError
from app.services.detection import DetectionService
from app.services.providers import ProviderService
from app.services.revision import RevisionService


def build_router(
    *,
    provider_service: ProviderService,
    detection_service: DetectionService,
    revision_service: RevisionService,
) -> APIRouter:
    router = APIRouter(prefix="/api")

    @router.post("/detect", response_model=DetectionResult)
    async def detect(payload: DetectionRequest) -> DetectionResult:
        try:
            return detection_service.detect(payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.get("/providers", response_model=list[ProviderResponse])
    async def list_providers() -> list[ProviderResponse]:
        return provider_service.list_providers()

    @router.post("/providers", response_model=ProviderResponse)
    async def upsert_provider(payload: ProviderUpsertRequest) -> ProviderResponse:
        try:
            return provider_service.upsert_provider(payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.post("/providers/test", response_model=ProviderTestResult)
    async def test_provider(payload: ProviderTestRequest) -> ProviderTestResult:
        try:
            return await provider_service.test_provider(payload)
        except (ValueError, ProviderError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.post("/revision/strategies", response_model=StrategyResponse)
    async def build_strategies(payload: StrategyRequest) -> StrategyResponse:
        try:
            return revision_service.build_suggestions(payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @router.post("/revision/generate", response_model=RevisionResult)
    async def generate_revision(payload: RevisionRequest) -> RevisionResult:
        try:
            return await revision_service.generate_revision(payload)
        except (ValueError, ProviderError) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    return router

