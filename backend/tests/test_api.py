from fastapi.testclient import TestClient

from app.core.storage import JsonStore
from app.main import create_app
from app.models.schemas import StoredProviderConfig
from app.services.detection import DetectionService
from app.services.providers import ProviderService
from app.services.revision import RevisionService


class FakeProviderClient:
    async def list_models(self, config: StoredProviderConfig) -> list[str]:
        return [config.modelName]

    async def chat_completion(self, config: StoredProviderConfig, messages, *, model_name=None) -> str:
        return '{"revised_text":"本文围绕实际模块分工展开说明，并补充了实现过程中的关键约束。","change_points":["增加了过程信息"]}'


def build_client(tmp_path) -> TestClient:
    provider_service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    app = create_app(
        provider_service=provider_service,
        detection_service=DetectionService(),
        revision_service=RevisionService(provider_service),
    )
    return TestClient(app)


def test_detect_endpoint_returns_segmented_result(tmp_path) -> None:
    client = build_client(tmp_path)
    response = client.post(
        "/api/detect",
        json={
            "rawText": "首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。综上所述，该方案具有重要意义。",
            "language": "zh-CN",
            "segmentMode": "auto",
            "thresholdProfile": "balanced",
        },
    )
    assert response.status_code == 200
    payload = response.json()
    assert payload["segmentResults"]
    assert "overallRisk" in payload


def test_provider_and_revision_endpoints(tmp_path) -> None:
    client = build_client(tmp_path)
    provider_response = client.post(
        "/api/providers",
        json={
            "label": "测试模型",
            "mode": "local",
            "baseUrl": "http://127.0.0.1:11434/v1",
            "modelName": "qwen2.5:7b",
            "enabled": True,
        },
    )
    assert provider_response.status_code == 200
    provider_id = provider_response.json()["id"]

    test_response = client.post("/api/providers/test", json={"providerId": provider_id})
    assert test_response.status_code == 200
    assert test_response.json()["success"] is True

    strategy_response = client.post(
        "/api/revision/strategies",
        json={
            "segmentId": "seg-1",
            "originalText": "首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。",
            "riskScore": 0.72,
            "reasons": ["连接词密度偏高，段落过渡方式较为集中。"],
            "featureSummary": {
                "sentenceLengthVariance": 0.1,
                "connectorDensity": 0.42,
                "repetitionDensity": 0.12,
                "genericPhraseDensity": 0.18,
                "structureRegularity": 0.83,
                "sentenceCount": 2,
                "tokenCount": 48,
            },
        },
    )
    assert strategy_response.status_code == 200
    strategy_id = strategy_response.json()["suggestions"][0]["strategyId"]

    revision_response = client.post(
        "/api/revision/generate",
        json={
            "segmentId": "seg-1",
            "originalText": "首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。",
            "strategyId": strategy_id,
            "providerId": provider_id,
            "modelName": "qwen2.5:7b",
            "userNotes": "保持学术表达。",
        },
    )
    assert revision_response.status_code == 200
    assert revision_response.json()["cautionLabel"] == "需人工核对"
