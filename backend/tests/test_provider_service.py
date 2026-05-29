import pytest

from app.core.storage import JsonStore
from app.models.schemas import ProviderMode, ProviderTestRequest, ProviderUpsertRequest, StoredProviderConfig
from app.providers.openai_compatible import ProviderError, build_endpoint
from app.services.providers import ProviderService, mask_api_key, normalize_base_url


class FakeProviderClient:
    async def list_models(self, config: StoredProviderConfig) -> list[str]:
        assert config.baseUrl == "http://127.0.0.1:11434/v1"
        return ["qwen2.5:7b", "llama3.1:8b"]

    async def chat_completion(
        self,
        config: StoredProviderConfig,
        messages,
        *,
        model_name=None,
        temperature=None,
        max_tokens=None,
    ):  # pragma: no cover
        return '{"revised_text": "示例文本", "change_points": ["补充细节"]}'


class FallbackProviderClient:
    async def list_models(self, config: StoredProviderConfig) -> list[str]:
        raise ProviderError("models unsupported")

    async def chat_completion(
        self,
        config: StoredProviderConfig,
        messages,
        *,
        model_name=None,
        temperature=None,
        max_tokens=None,
    ):
        assert model_name == config.modelName
        return "OK"


def test_normalize_base_url_and_masking() -> None:
    assert normalize_base_url(" http://localhost:1234/v1/ ") == "http://localhost:1234/v1"
    assert mask_api_key("sk-1234567890") == "sk-***7890"
    assert mask_api_key("sk-sp-1234567890") == "sk-sp-***7890"
    assert mask_api_key("short") == "***"
    assert (
        build_endpoint("http://127.0.0.1:11434", "chat/completions")
        == "http://127.0.0.1:11434/v1/chat/completions"
    )
    assert (
        build_endpoint("https://open.bigmodel.cn/api/paas/v4", "chat/completions")
        == "https://open.bigmodel.cn/api/paas/v4/chat/completions"
    )


@pytest.mark.asyncio
async def test_provider_service_upsert_and_test(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="本地 Ollama",
            mode=ProviderMode.LOCAL,
            baseUrl="http://127.0.0.1:11434/v1/",
            modelName="qwen2.5:7b",
        )
    )

    providers = service.list_providers()
    assert len(providers) == 1
    assert providers[0].id == response.id
    assert providers[0].baseUrl == "http://127.0.0.1:11434/v1"

    result = await service.test_provider(ProviderTestRequest(providerId=response.id))
    assert result.success is True
    assert "连接成功" in result.message
    assert "qwen2.5:7b" in result.models


@pytest.mark.asyncio
async def test_provider_service_falls_back_when_models_endpoint_is_missing(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FallbackProviderClient())
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="智谱 GLM",
            mode=ProviderMode.REMOTE,
            baseUrl="https://open.bigmodel.cn/api/paas/v4",
            modelName="glm-5",
            apiKey="test-key",
        )
    )

    result = await service.test_provider(ProviderTestRequest(providerId=response.id))
    assert result.success is True
    assert result.models == ["glm-5"]
    assert "轻量调用" in result.message


def test_upsert_provider_preserves_existing_api_key_when_blank_string_is_submitted(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="阿里云百炼",
            mode=ProviderMode.REMOTE,
            baseUrl="https://dashscope.aliyuncs.com/compatible-mode/v1/",
            modelName="qwen-plus",
            apiKey="sk-test-123456",
        )
    )

    service.upsert_provider(
        ProviderUpsertRequest(
            id=response.id,
            label="阿里云百炼",
            mode=ProviderMode.REMOTE,
            baseUrl="https://dashscope.aliyuncs.com/compatible-mode/v1/",
            modelName="qwen-max",
            apiKey="",
        )
    )

    stored = service.get_provider(response.id)
    assert stored.apiKey == "sk-test-123456"
    assert stored.modelName == "qwen-max"


def test_resolve_test_config_merges_inline_changes_for_existing_provider(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="阿里云百炼",
            mode=ProviderMode.REMOTE,
            baseUrl="https://dashscope.aliyuncs.com/compatible-mode/v1/",
            modelName="qwen-plus",
            apiKey="sk-old-123456",
        )
    )

    config = service._resolve_test_config(
        ProviderTestRequest(
            providerId=response.id,
            label="阿里云百炼",
            mode=ProviderMode.REMOTE,
            baseUrl="https://dashscope.aliyuncs.com/compatible-mode/v1",
            modelName="qwen-max",
            apiKey="sk-new-654321",
            timeoutSeconds=45,
            maxOutputTokens=800,
            temperature=0.3,
            capabilities=["chat", "models"],
            enabled=True,
        )
    )

    assert config.id == response.id
    assert config.baseUrl == "https://dashscope.aliyuncs.com/compatible-mode/v1"
    assert config.modelName == "qwen-max"
    assert config.apiKey == "sk-new-654321"
    assert config.timeoutSeconds == 45


@pytest.mark.asyncio
async def test_remote_provider_without_api_key_fails_fast(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"))
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="阿里云百炼",
            mode=ProviderMode.REMOTE,
            baseUrl="https://dashscope.aliyuncs.com/compatible-mode/v1/",
            modelName="qwen-plus",
        )
    )

    with pytest.raises(ProviderError, match="API Key"):
        await service.chat_completion(
            response.id,
            [{"role": "user", "content": "hello"}],
            model_name="qwen-plus",
        )


@pytest.mark.asyncio
async def test_disabled_provider_cannot_generate_chat_completion(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"), client=FakeProviderClient())
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="本地 Ollama",
            mode=ProviderMode.LOCAL,
            baseUrl="http://127.0.0.1:11434/v1",
            modelName="qwen2.5:7b",
            enabled=False,
        )
    )

    with pytest.raises(ValueError, match="已停用"):
        await service.chat_completion(
            response.id,
            [{"role": "user", "content": "hello"}],
            model_name="qwen2.5:7b",
        )


@pytest.mark.asyncio
async def test_aliyun_coding_plan_key_is_rejected_on_generic_dashscope_endpoint(tmp_path) -> None:
    service = ProviderService(store=JsonStore(tmp_path / "providers.json"))
    response = service.upsert_provider(
        ProviderUpsertRequest(
            label="阿里云百炼",
            mode=ProviderMode.REMOTE,
            baseUrl="https://dashscope.aliyuncs.com/compatible-mode/v1",
            modelName="qwen-plus",
            apiKey="sk-sp-1234567890",
        )
    )

    with pytest.raises(ProviderError, match="Coding Plan 专属 API Key"):
        await service.chat_completion(
            response.id,
            [{"role": "user", "content": "hello"}],
            model_name="qwen-plus",
        )
