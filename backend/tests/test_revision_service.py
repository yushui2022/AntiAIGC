import pytest

from app.core.storage import JsonStore
from app.models.schemas import (
    FeatureSummary,
    ProviderMode,
    ProviderUpsertRequest,
    RevisionRequest,
    StrategyRequest,
)
from app.services.providers import ProviderService
from app.services.revision import RevisionService


class FakeProviderClient:
    async def list_models(self, config):  # pragma: no cover
        return [config.modelName]

    async def chat_completion(self, config, messages, *, model_name=None):
        assert "不伪造数据" in messages[0]["content"]
        return (
            '{"revised_text":"本文在现有研究基础上，结合具体模块分工，对系统实现过程进行了更细致的说明。",'
            '"change_points":["补充了过程信息","降低了模板化连接词"]}'
        )


def build_feature_summary() -> FeatureSummary:
    return FeatureSummary(
        sentenceLengthVariance=0.12,
        connectorDensity=0.48,
        repetitionDensity=0.16,
        genericPhraseDensity=0.31,
        structureRegularity=0.8,
        sentenceCount=3,
        tokenCount=56,
    )


def test_strategy_generation_prefers_risk_aligned_items(tmp_path) -> None:
    provider_service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    revision_service = RevisionService(provider_service)
    response = revision_service.build_suggestions(
        StrategyRequest(
            segmentId="seg-1",
            originalText="首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。",
            riskScore=0.71,
            reasons=["连接词密度偏高，段落过渡方式较为集中。", "泛化表达偏多，具体情境与限定条件较少。"],
            featureSummary=build_feature_summary(),
        )
    )
    assert response.segmentId == "seg-1"
    assert response.suggestions[0].strategyId in {"sentence_rhythm", "detail_enrichment"}
    assert len(response.suggestions) == 3


@pytest.mark.asyncio
async def test_generate_revision_uses_provider_output(tmp_path) -> None:
    provider_service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    provider = provider_service.upsert_provider(
        ProviderUpsertRequest(
            label="测试模型",
            mode=ProviderMode.LOCAL,
            baseUrl="http://127.0.0.1:11434/v1",
            modelName="qwen2.5:7b",
        )
    )
    revision_service = RevisionService(provider_service)

    result = await revision_service.generate_revision(
        RevisionRequest(
            segmentId="seg-1",
            originalText="首先，本文从系统设计展开分析。其次，系统实现进一步说明模块关系。",
            strategyId="sentence_rhythm",
            providerId=provider.id,
            modelName="qwen2.5:7b",
            userNotes="保持原意，不要虚构案例。",
        )
    )
    assert result.segmentId == "seg-1"
    assert result.cautionLabel == "需人工核对"
    assert "更细致的说明" in result.revisedText
    assert result.diffSummary

