from __future__ import annotations

from app.detectors.features import ExtractedFeatures, extract_features, segment_text
from app.detectors.statistical import StatisticalDetector
from app.detectors.style_classifier import StyleClassifier
from app.models.schemas import (
    DetectionRequest,
    DetectionResult,
    DetectorBreakdown,
    SegmentResult,
    ThresholdProfile,
)


class DetectionService:
    THRESHOLDS = {
        ThresholdProfile.BALANCED: 0.58,
        ThresholdProfile.CONSERVATIVE: 0.66,
        ThresholdProfile.SENSITIVE: 0.5,
    }

    def __init__(
        self,
        *,
        statistical_detector: StatisticalDetector | None = None,
        style_classifier: StyleClassifier | None = None,
    ):
        self.statistical_detector = statistical_detector or StatisticalDetector()
        self.style_classifier = style_classifier or StyleClassifier()

    def detect(self, request: DetectionRequest) -> DetectionResult:
        raw_text = request.rawText.strip()
        if not raw_text:
            raise ValueError("请输入待分析的文本。")

        segments = segment_text(raw_text, request.segmentMode.value)
        if not segments:
            raise ValueError("未识别到可分析的文本片段。")

        warnings = self._build_warnings(raw_text, request.language)
        segment_results: list[SegmentResult] = []
        style_scores: list[float] = []
        statistical_scores: list[float] = []
        risk_scores: list[float] = []

        for index, segment in enumerate(segments, start=1):
            features = extract_features(segment)
            statistical_risk = self.statistical_detector.score(features)
            style_risk = self.style_classifier.score(segment, features)
            final_risk = round(min(1.0, max(0.0, 0.45 * statistical_risk + 0.55 * style_risk)), 3)
            segment_results.append(
                SegmentResult(
                    segmentId=f"seg-{index}",
                    text=segment,
                    riskScore=final_risk,
                    reasons=self._build_reasons(features, final_risk),
                    featureSummary=features.to_summary(),
                )
            )
            style_scores.append(style_risk)
            statistical_scores.append(statistical_risk)
            risk_scores.append(final_risk)

        overall_risk = round(min(1.0, (sum(risk_scores) / len(risk_scores)) * 0.75 + max(risk_scores) * 0.25), 3)
        breakdown = DetectorBreakdown(
            statisticalRisk=round(sum(statistical_scores) / len(statistical_scores), 3),
            styleRisk=round(sum(style_scores) / len(style_scores), 3),
            finalRisk=overall_risk,
        )
        return DetectionResult(
            overallRisk=overall_risk,
            segmentResults=segment_results,
            detectorBreakdown=breakdown,
            warnings=warnings,
            threshold=self.THRESHOLDS[request.thresholdProfile],
            thresholdProfile=request.thresholdProfile,
        )

    def _build_warnings(self, raw_text: str, language: str) -> list[str]:
        warnings: list[str] = []
        if len(raw_text) < 90:
            warnings.append("文本较短，风险分更适合当作提示信号，而不是结论。")
        if not language.lower().startswith("zh"):
            warnings.append("当前阈值针对中文学术写作调校，其他语种仅提供基础参考。")
        return warnings

    def _build_reasons(self, features: ExtractedFeatures, risk_score: float) -> list[str]:
        reasons: list[str] = []
        if features.connector_density >= 0.34:
            reasons.append("连接词密度偏高，段落过渡方式较为集中。")
        if features.generic_phrase_density >= 0.28:
            reasons.append("泛化表达偏多，具体情境与限定条件较少。")
        if features.structure_regularity >= 0.72 and features.sentence_length_variance <= 0.22:
            reasons.append("句式节奏较为整齐，长短句变化不够明显。")
        if features.repetition_density >= 0.16:
            reasons.append("局部短语重复率偏高，存在表达复用迹象。")
        if features.sentence_opener_consistency >= 0.45:
            reasons.append("多句开头方式相近，段落推进显得较模板化。")
        if not reasons:
            if risk_score >= 0.55:
                reasons.append("整体表达较顺滑，但高风险来源不集中，建议结合人工判断。")
            else:
                reasons.append("当前片段的模板化特征不明显，可继续人工润色。")
        return reasons

