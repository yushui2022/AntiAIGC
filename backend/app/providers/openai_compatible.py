from __future__ import annotations

import re
from typing import Any

import httpx

from app.models.schemas import ProviderMode, StoredProviderConfig

VERSIONED_BASE_URL_PATTERN = re.compile(r"/v\d+(?:\.\d+)?$")


class ProviderError(RuntimeError):
    pass


def build_endpoint(base_url: str, path: str) -> str:
    normalized = base_url.strip().rstrip("/")
    if VERSIONED_BASE_URL_PATTERN.search(normalized):
        return f"{normalized}/{path}"
    return f"{normalized}/v1/{path}"


def is_aliyun_coding_plan_base_url(base_url: str) -> bool:
    return "coding.dashscope.aliyuncs.com" in base_url


def is_aliyun_dashscope_base_url(base_url: str) -> bool:
    return "dashscope.aliyuncs.com/compatible-mode" in base_url


def is_aliyun_coding_plan_key(api_key: str | None) -> bool:
    return (api_key or "").strip().startswith("sk-sp-")


class OpenAICompatibleClient:
    async def list_models(self, config: StoredProviderConfig) -> list[str]:
        response = await self._request(config, "GET", "models")
        payload = response.json()
        data = payload.get("data", [])
        return [item.get("id", "") for item in data if item.get("id")]

    async def chat_completion(
        self,
        config: StoredProviderConfig,
        messages: list[dict[str, str]],
        *,
        model_name: str | None = None,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> str:
        payload: dict[str, Any] = {
            "model": model_name or config.modelName,
            "messages": messages,
            "temperature": temperature if temperature is not None else config.temperature,
            "max_tokens": max_tokens if max_tokens is not None else config.maxOutputTokens,
        }
        response = await self._request(config, "POST", "chat/completions", json=payload)
        body = response.json()
        choices = body.get("choices", [])
        if not choices:
            raise ProviderError("模型返回为空，无法生成候选稿。")
        content = choices[0].get("message", {}).get("content", "")
        if not content:
            raise ProviderError("模型未返回文本内容。")
        return content

    async def _request(
        self,
        config: StoredProviderConfig,
        method: str,
        path: str,
        *,
        json: dict[str, Any] | None = None,
    ) -> httpx.Response:
        if config.mode == ProviderMode.REMOTE and not config.apiKey:
            raise ProviderError("当前远程 Provider 未配置 API Key，请先保存配置。")

        if is_aliyun_dashscope_base_url(config.baseUrl) and is_aliyun_coding_plan_key(config.apiKey):
            raise ProviderError(
                "检测到你填写的是阿里云百炼 Coding Plan 专属 API Key（sk-sp-...）。"
                "请改用 https://coding.dashscope.aliyuncs.com/v1，并选择 Coding Plan 支持的模型。"
            )

        if is_aliyun_coding_plan_base_url(config.baseUrl) and not is_aliyun_coding_plan_key(config.apiKey):
            raise ProviderError(
                "当前接口是阿里云百炼 Coding Plan，必须使用 sk-sp- 开头的套餐专属 API Key。"
            )

        headers = {"Content-Type": "application/json"}
        if config.apiKey:
            headers["Authorization"] = f"Bearer {config.apiKey}"

        url = build_endpoint(config.baseUrl, path)
        try:
            async with httpx.AsyncClient(timeout=config.timeoutSeconds) as client:
                response = await client.request(method, url, headers=headers, json=json)
                response.raise_for_status()
                return response
        except httpx.HTTPStatusError as exc:
            detail = exc.response.text.strip() or exc.response.reason_phrase
            raise ProviderError(f"Provider 请求失败：{detail}") from exc
        except httpx.HTTPError as exc:
            raise ProviderError(f"无法连接到 Provider：{exc}") from exc
