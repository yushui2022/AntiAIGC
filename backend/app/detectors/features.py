from __future__ import annotations

import re
from dataclasses import dataclass
from statistics import pstdev, pvariance

from app.models.schemas import FeatureSummary

CONNECTOR_TERMS = (
    "首先",
    "其次",
    "再次",
    "最后",
    "此外",
    "另外",
    "综上所述",
    "总而言之",
    "值得注意的是",
    "由此可见",
    "一方面",
    "另一方面",
    "进一步而言",
    "同时",
)

GENERIC_PHRASES = (
    "具有重要意义",
    "可以看出",
    "不可忽视",
    "在一定程度上",
    "起到重要作用",
    "随着研究的深入",
    "需要指出的是",
    "总的来说",
    "总体而言",
)

SENTENCE_SPLIT_PATTERN = re.compile(r"[。！？!?；;]+")
TOKEN_PATTERN = re.compile(r"[\u4e00-\u9fff]|[A-Za-z0-9_]+")


def clamp(value: float, lower: float = 0.0, upper: float = 1.0) -> float:
    return max(lower, min(upper, value))


def tokenize_text(text: str) -> list[str]:
    return TOKEN_PATTERN.findall(text)


def split_sentences(text: str) -> list[str]:
    return [segment.strip(" ，,、\n\t") for segment in SENTENCE_SPLIT_PATTERN.split(text) if segment.strip()]


def count_occurrences(text: str, phrases: tuple[str, ...]) -> tuple[int, list[str]]:
    total = 0
    matched: list[str] = []
    for phrase in phrases:
        hits = text.count(phrase)
        if hits:
            total += hits
            matched.append(phrase)
    return total, matched


def segment_text(raw_text: str, mode: str) -> list[str]:
    normalized = raw_text.replace("\r\n", "\n").replace("\r", "\n").strip()
    if not normalized:
        return []

    paragraphs = [paragraph.strip() for paragraph in re.split(r"\n\s*\n", normalized) if paragraph.strip()]
    if mode == "paragraph":
        return paragraphs

    segments: list[str] = []
    for paragraph in paragraphs:
        sentences = split_sentences(paragraph)
        if len(paragraph) <= 100 and len(sentences) <= 3:
            segments.append(paragraph)
            continue

        chunk: list[str] = []
        chunk_length = 0
        for sentence in sentences:
            estimated_length = chunk_length + len(sentence)
            if chunk and (estimated_length > 180 or len(chunk) >= 2):
                segments.append("。".join(chunk) + "。")
                chunk = [sentence]
                chunk_length = len(sentence)
            else:
                chunk.append(sentence)
                chunk_length = estimated_length
        if chunk:
            segments.append("。".join(chunk) + "。")
    return segments


@dataclass(slots=True)
class ExtractedFeatures:
    sentence_length_variance: float
    connector_density: float
    repetition_density: float
    generic_phrase_density: float
    structure_regularity: float
    sentence_count: int
    token_count: int
    sentence_opener_consistency: float
    long_sentence_ratio: float
    matched_connectors: list[str]
    matched_generic_phrases: list[str]

    def to_summary(self) -> FeatureSummary:
        return FeatureSummary(
            sentenceLengthVariance=round(self.sentence_length_variance, 3),
            connectorDensity=round(self.connector_density, 3),
            repetitionDensity=round(self.repetition_density, 3),
            genericPhraseDensity=round(self.generic_phrase_density, 3),
            structureRegularity=round(self.structure_regularity, 3),
            sentenceCount=self.sentence_count,
            tokenCount=self.token_count,
        )


def _compute_repetition_density(tokens: list[str]) -> float:
    if len(tokens) < 4:
        return 0.0
    bigrams = ["".join(tokens[index : index + 2]) for index in range(len(tokens) - 1)]
    counts: dict[str, int] = {}
    repeated = 0
    for bigram in bigrams:
        counts[bigram] = counts.get(bigram, 0) + 1
    for value in counts.values():
        if value > 1:
            repeated += value - 1
    return clamp(repeated / max(len(bigrams), 1) * 2.4)


def _sentence_opener_consistency(sentences: list[str]) -> float:
    if len(sentences) < 2:
        return 0.0
    openers = [sentence[:4] for sentence in sentences]
    most_common = max(openers.count(opener) for opener in openers)
    return clamp((most_common - 1) / max(len(sentences) - 1, 1))


def extract_features(text: str) -> ExtractedFeatures:
    sentences = split_sentences(text) or [text.strip()]
    sentence_lengths = [len(re.sub(r"\s+", "", sentence)) for sentence in sentences]
    mean_length = sum(sentence_lengths) / max(len(sentence_lengths), 1)
    variance = pvariance(sentence_lengths) if len(sentence_lengths) > 1 else 0.0
    normalized_variance = clamp(variance / max(mean_length * mean_length, 1.0) * 4.0)
    length_std = pstdev(sentence_lengths) if len(sentence_lengths) > 1 else 0.0
    structure_regularity = clamp(1.0 - (length_std / max(mean_length, 1.0)))

    connector_hits, matched_connectors = count_occurrences(text, CONNECTOR_TERMS)
    generic_hits, matched_generic = count_occurrences(text, GENERIC_PHRASES)
    tokens = tokenize_text(text)

    connector_density = clamp(connector_hits / max(len(sentences), 1) / 2.2)
    generic_density = clamp(generic_hits / max(len(sentences), 1) / 1.8)
    repetition_density = _compute_repetition_density(tokens)
    opener_consistency = _sentence_opener_consistency(sentences)
    long_sentence_ratio = clamp(sum(length > 38 for length in sentence_lengths) / len(sentence_lengths))

    return ExtractedFeatures(
        sentence_length_variance=normalized_variance,
        connector_density=connector_density,
        repetition_density=repetition_density,
        generic_phrase_density=generic_density,
        structure_regularity=structure_regularity,
        sentence_count=len(sentences),
        token_count=len(tokens),
        sentence_opener_consistency=opener_consistency,
        long_sentence_ratio=long_sentence_ratio,
        matched_connectors=matched_connectors,
        matched_generic_phrases=matched_generic,
    )
