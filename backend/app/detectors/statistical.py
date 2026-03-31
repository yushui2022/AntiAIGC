from __future__ import annotations

from app.detectors.features import ExtractedFeatures, clamp


class StatisticalDetector:
    def score(self, features: ExtractedFeatures) -> float:
        variance_signal = 1.0 - features.sentence_length_variance
        score = (
            0.28 * features.structure_regularity
            + 0.24 * features.repetition_density
            + 0.18 * features.connector_density
            + 0.16 * features.generic_phrase_density
            + 0.14 * variance_signal
        )
        return round(clamp(score), 3)

