from __future__ import annotations

import json
import re

from app.detectors.features import count_occurrences, split_sentences
from app.models.schemas import (
    RevisionRequest,
    RevisionResult,
    RevisionSuggestion,
    StrategyRequest,
    StrategyResponse,
)
from app.services.providers import ProviderService

STRATEGY_LIBRARY: dict[str, dict[str, list[str] | str]] = {
    "detail_enrichment": {
        "title": "补充具体情境与细节",
        "rationale": "把抽象判断落到场景、对象、过程或限定条件上，减少空泛表述。",
        "caveats": [
            "没有把握的数据不要补写。",
            "可以保留“具体案例可在此补充”等占位提示。",
        ],
        "diffSummary": [
            "优先增加对象、条件或过程描述。",
            "避免只保留结论而缺少支撑。",
        ],
    },
    "sentence_rhythm": {
        "title": "调整句式节奏与连接方式",
        "rationale": "减少对统一连接词的依赖，拆分或合并句子，让段落推进更自然。",
        "caveats": [
            "不要为变化而变化，逻辑顺序仍需清晰。",
            "必要时保留少量显式连接词。",
        ],
        "diffSummary": [
            "重新组合长短句，避免节奏过于整齐。",
            "替换部分模板化过渡。",
        ],
    },
    "evidence_anchor": {
        "title": "把结论落到依据与观察",
        "rationale": "补出方法、实验现象、材料来源或论证路径，让判断更有来处。",
        "caveats": [
            "没有实验或数据时，不要虚构引用与结果。",
            "可以改成“本文从...展开分析”一类审慎写法。",
        ],
        "diffSummary": [
            "增强论证链条与依据描述。",
            "让段落从“结论陈述”变成“结论+支撑”。",
        ],
    },
    "voice_grounding": {
        "title": "加入研究者视角与限定条件",
        "rationale": "适度加入“本文关注”“在本研究语境下”等限定，让表达更贴近人工写作。",
        "caveats": [
            "主观表达要克制，不要破坏学术语气。",
            "限定条件应与原文一致。",
        ],
        "diffSummary": [
            "增加研究语境或适用边界。",
            "保留审慎语气，减少泛化断言。",
        ],
    },
}


class RevisionService:
    def __init__(self, provider_service: ProviderService):
        self.provider_service = provider_service

    def build_suggestions(self, request: StrategyRequest) -> StrategyResponse:
        selected: list[str] = []
        joined_reasons = " ".join(request.reasons)

        if "连接词" in joined_reasons or request.featureSummary.structureRegularity >= 0.72:
            selected.append("sentence_rhythm")
        if "泛化表达" in joined_reasons or request.featureSummary.genericPhraseDensity >= 0.25:
            selected.append("detail_enrichment")
        if request.featureSummary.repetitionDensity >= 0.12 or request.riskScore >= 0.6:
            selected.append("evidence_anchor")
        if request.featureSummary.sentenceCount <= 3 or request.featureSummary.connectorDensity >= 0.2:
            selected.append("voice_grounding")

        for strategy_id in STRATEGY_LIBRARY:
            if strategy_id not in selected:
                selected.append(strategy_id)
            if len(selected) == 3:
                break

        suggestions = [
            RevisionSuggestion(
                strategyId=strategy_id,
                title=str(STRATEGY_LIBRARY[strategy_id]["title"]),
                rationale=str(STRATEGY_LIBRARY[strategy_id]["rationale"]),
                caveats=list(STRATEGY_LIBRARY[strategy_id]["caveats"]),  # type: ignore[arg-type]
                diffSummary=list(STRATEGY_LIBRARY[strategy_id]["diffSummary"]),  # type: ignore[arg-type]
            )
            for strategy_id in selected[:3]
        ]
        return StrategyResponse(segmentId=request.segmentId, suggestions=suggestions)

    async def generate_revision(self, request: RevisionRequest) -> RevisionResult:
        if request.strategyId not in STRATEGY_LIBRARY:
            raise ValueError("未识别到指定的修订策略。")

        strategy = STRATEGY_LIBRARY[request.strategyId]
        messages = self._build_prompt(request, strategy)
        provider_config, raw_output = await self.provider_service.chat_completion(
            request.providerId,
            messages,
            model_name=request.modelName,
        )
        revised_text, model_change_points = self._parse_model_output(raw_output)
        if not revised_text:
            raise ValueError("模型未返回可用的候选稿。")

        return RevisionResult(
            segmentId=request.segmentId,
            strategyId=request.strategyId,
            providerId=request.providerId,
            modelLabel=provider_config.label,
            originalText=request.originalText,
            revisedText=revised_text,
            diffSummary=self._summarize_diff(request.originalText, revised_text, request.strategyId, model_change_points),
        )

    def _build_prompt(self, request: RevisionRequest, strategy: dict[str, list[str] | str]) -> list[dict[str, str]]:
        notes = request.userNotes.strip() if request.userNotes else "无额外说明。"
        system_prompt = (
            "你是一名谨慎的学术写作助手。"
            "你的任务是帮助用户提升段落的原创性表达和论证具体性，而不是制造绕过检测的内容。"
            "必须保持原意，不夸造事实，不伪造数据、文献、政策或引文。"
            "如果原文没有具体细节，可以保留概括性表达，或使用“具体案例可在此补充”等提示。"
            "请输出 JSON，包含 revised_text 和 change_points 两个字段。"
        )
        user_prompt = (
            f"原文片段：\n{request.originalText}\n\n"
            f"修订方向：{strategy['title']}\n"
            f"方向说明：{strategy['rationale']}\n"
            f"用户补充要求：{notes}\n\n"
            "请根据以上方向生成一版候选稿，保持中文学术写作语气。"
            "revised_text 中不要添加标题，不要添加项目符号。"
            "change_points 需要列出 2 到 4 条修改重点。"
        )
        return [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ]

    def _parse_model_output(self, raw_output: str) -> tuple[str, list[str]]:
        stripped = raw_output.strip().strip("`")
        json_candidate = self._extract_json(stripped)
        if json_candidate:
            try:
                payload = json.loads(json_candidate)
                revised = str(payload.get("revised_text", "")).strip()
                change_points = [str(item).strip() for item in payload.get("change_points", []) if str(item).strip()]
                return revised, change_points
            except json.JSONDecodeError:
                pass
        cleaned = re.sub(r"^json", "", stripped, flags=re.IGNORECASE).strip()
        return cleaned, []

    def _extract_json(self, raw_output: str) -> str | None:
        match = re.search(r"\{[\s\S]*\}", raw_output)
        return match.group(0) if match else None

    def _summarize_diff(
        self,
        original_text: str,
        revised_text: str,
        strategy_id: str,
        model_change_points: list[str],
    ) -> list[str]:
        summary = list(model_change_points[:2])

        original_sentences = split_sentences(original_text)
        revised_sentences = split_sentences(revised_text)
        if len(revised_sentences) != len(original_sentences):
            summary.append("调整了句子切分方式，使段落节奏更自然。")
        if len(revised_text) > len(original_text):
            summary.append("补充了更多限定条件或展开信息，支撑原有观点。")
        else:
            summary.append("在保留原意的前提下压缩了模板化表达。")

        original_connectors, _ = count_occurrences(original_text, ("首先", "其次", "综上所述", "总而言之"))
        revised_connectors, _ = count_occurrences(revised_text, ("首先", "其次", "综上所述", "总而言之"))
        if revised_connectors < original_connectors:
            summary.append("降低了统一连接词的集中使用。")

        if strategy_id == "detail_enrichment":
            summary.append("增强了对象、过程或场景信息。")
        elif strategy_id == "evidence_anchor":
            summary.append("让判断与依据之间的衔接更完整。")
        elif strategy_id == "voice_grounding":
            summary.append("加入了更审慎的研究语境限定。")

        deduplicated: list[str] = []
        for item in summary:
            cleaned = item.strip()
            if cleaned and cleaned not in deduplicated:
                deduplicated.append(cleaned)
        return deduplicated[:4]

