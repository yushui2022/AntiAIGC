from __future__ import annotations

import uuid
from pathlib import Path

from app.core.storage import JsonStore
from app.models.schemas import (
    ProviderResponse,
    ProviderTestRequest,
    ProviderTestResult,
    ProviderUpsertRequest,
    StoredProviderConfig,
)
from app.providers.openai_compatible import OpenAICompatibleClient, ProviderError


def normalize_base_url(base_url: str) -> str:
    return base_url.strip().rstrip("/")


def mask_api_key(api_key: str | None) -> str | None:
    if not api_key:
        return None
    if api_key.startswith("sk-sp-"):
        return f"sk-sp-***{api_key[-4:]}"
    if len(api_key) <= 7:
        return "***"
    return f"{api_key[:3]}***{api_key[-4:]}"


class ProviderService:
    def __init__(
        self,
        *,
        store: JsonStore | None = None,
        client: OpenAICompatibleClient | None = None,
    ):
        base_dir = Path(__file__).resolve().parents[2]
        self.store = store or JsonStore(base_dir / "data" / "providers.json")
        self.client = client or OpenAICompatibleClient()

    def list_providers(self) -> list[ProviderResponse]:
        providers = [self._to_response(record) for record in self._load()]
        return sorted(providers, key=lambda item: (not item.enabled, item.label.lower()))

    def upsert_provider(self, request: ProviderUpsertRequest) -> ProviderResponse:
        records = self._load()
        normalized_url = normalize_base_url(request.baseUrl)
        provider_id = request.id or str(uuid.uuid4())

        existing = next((record for record in records if record.id == provider_id), None)
        api_key = (
            request.apiKey
            if request.apiKey not in (None, "")
            else (existing.apiKey if existing else None)
        )

        updated = StoredProviderConfig(
            id=provider_id,
            label=request.label.strip(),
            mode=request.mode,
            baseUrl=normalized_url,
            modelName=request.modelName.strip(),
            apiKey=api_key.strip() if api_key else None,
            timeoutSeconds=request.timeoutSeconds,
            maxOutputTokens=request.maxOutputTokens,
            temperature=request.temperature,
            capabilities=request.capabilities,
            enabled=request.enabled,
        )

        without_current = [record for record in records if record.id != provider_id]
        without_current.append(updated)
        self._save(without_current)
        return self._to_response(updated)

    def get_provider(self, provider_id: str) -> StoredProviderConfig:
        provider = next((record for record in self._load() if record.id == provider_id), None)
        if provider is None:
            raise ValueError("未找到指定的 Provider 配置。")
        return provider

    async def test_provider(self, request: ProviderTestRequest) -> ProviderTestResult:
        config = self._resolve_test_config(request)
        try:
            models = await self.client.list_models(config)
            message = "连接成功"
            if models:
                message = f"连接成功，探测到 {len(models)} 个模型。"
            return ProviderTestResult(
                success=True,
                message=message,
                models=models,
                resolvedBaseUrl=config.baseUrl,
            )
        except ProviderError:
            await self.client.chat_completion(
                config,
                [{"role": "user", "content": "Reply with OK only."}],
                model_name=config.modelName,
                temperature=0,
                max_tokens=8,
            )
            return ProviderTestResult(
                success=True,
                message="连接成功，模型列表接口未返回结果，已通过轻量调用验证当前模型可用。",
                models=[config.modelName],
                resolvedBaseUrl=config.baseUrl,
            )

    async def chat_completion(
        self,
        provider_id: str,
        messages: list[dict[str, str]],
        *,
        model_name: str | None = None,
    ) -> tuple[StoredProviderConfig, str]:
        config = self.get_provider(provider_id)
        if not config.enabled:
            raise ValueError("当前 Provider 已停用，请先启用后再调用。")
        output = await self.client.chat_completion(config, messages, model_name=model_name)
        return config, output

    def _resolve_test_config(self, request: ProviderTestRequest) -> StoredProviderConfig:
        if request.providerId:
            existing = self.get_provider(request.providerId)
            has_inline_override = any(
                value not in (None, "")
                for value in (request.label, request.baseUrl, request.modelName, request.apiKey)
            )
            if not has_inline_override:
                return existing
            return StoredProviderConfig(
                id=existing.id,
                label=(request.label or existing.label).strip(),
                mode=request.mode or existing.mode,
                baseUrl=normalize_base_url(request.baseUrl or existing.baseUrl),
                modelName=(request.modelName or existing.modelName).strip(),
                apiKey=(
                    request.apiKey.strip()
                    if request.apiKey not in (None, "")
                    else existing.apiKey
                ),
                timeoutSeconds=request.timeoutSeconds,
                maxOutputTokens=request.maxOutputTokens,
                temperature=request.temperature,
                capabilities=request.capabilities,
                enabled=request.enabled,
            )
        if not request.baseUrl or not request.modelName or not request.label:
            raise ValueError("测试未保存的 Provider 时，label、baseUrl 和 modelName 为必填项。")
        return StoredProviderConfig(
            id="ephemeral",
            label=request.label.strip(),
            mode=request.mode,
            baseUrl=normalize_base_url(request.baseUrl),
            modelName=request.modelName.strip(),
            apiKey=request.apiKey.strip() if request.apiKey else None,
            timeoutSeconds=request.timeoutSeconds,
            maxOutputTokens=request.maxOutputTokens,
            temperature=request.temperature,
            capabilities=request.capabilities,
            enabled=request.enabled,
        )

    def _load(self) -> list[StoredProviderConfig]:
        raw_records = self.store.read()
        return [StoredProviderConfig.model_validate(record) for record in raw_records]

    def _save(self, records: list[StoredProviderConfig]) -> None:
        self.store.write([record.model_dump() for record in records])

    def _to_response(self, config: StoredProviderConfig) -> ProviderResponse:
        return ProviderResponse(
            id=config.id,
            label=config.label,
            mode=config.mode,
            baseUrl=config.baseUrl,
            modelName=config.modelName,
            apiKeyRef=mask_api_key(config.apiKey),
            timeoutSeconds=config.timeoutSeconds,
            maxOutputTokens=config.maxOutputTokens,
            temperature=config.temperature,
            capabilities=config.capabilities,
            enabled=config.enabled,
        )
