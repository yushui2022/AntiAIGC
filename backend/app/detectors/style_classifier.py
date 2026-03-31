from __future__ import annotations

from app.detectors.features import ExtractedFeatures, clamp

TEMPLATE_PHRASES = (
    "首先",
    "其次",
    "综上所述",
    "总而言之",
    "由此可见",
    "值得注意的是",
    "可以看出",
)


class StyleClassifier:
    def score(self, text: str, features: ExtractedFeatures) -> float:
        phrase_hits = sum(text.count(phrase) for phrase in TEMPLATE_PHRASES)
        cue_score = clamp(phrase_hits / 5)
        rhythm_uniformity = 1.0 - features.sentence_length_variance
        score = (
            0.22 * features.connector_density
            + 0.22 * features.generic_phrase_density
            + 0.18 * features.structure_regularity
            + 0.14 * features.sentence_opener_consistency
            + 0.14 * rhythm_uniformity
            + 0.10 * cue_score
        )
        return round(clamp(score), 3)

