from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import build_router
from app.services.detection import DetectionService
from app.services.providers import ProviderService
from app.services.revision import RevisionService


def create_app(
    *,
    provider_service: ProviderService | None = None,
    detection_service: DetectionService | None = None,
    revision_service: RevisionService | None = None,
) -> FastAPI:
    provider_service = provider_service or ProviderService()
    detection_service = detection_service or DetectionService()
    revision_service = revision_service or RevisionService(provider_service)

    app = FastAPI(
        title="Paper Originality Assistant",
        version="0.1.0",
        description="Local originality enhancement and AIGC risk analysis service.",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://127.0.0.1:5173", "http://localhost:5173"],
        allow_methods=["*"],
        allow_headers=["*"],
        allow_credentials=True,
    )
    app.include_router(
        build_router(
            provider_service=provider_service,
            detection_service=detection_service,
            revision_service=revision_service,
        )
    )

    @app.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return app


app = create_app()

