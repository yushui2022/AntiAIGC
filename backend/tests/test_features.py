from app.detectors.features import extract_features, segment_text


def test_segment_text_splits_long_paragraphs() -> None:
    raw_text = (
        "首先，本文围绕系统设计展开说明，整体结构较为统一，并且在多个句子中使用相似的推进方式。"
        "其次，系统会进一步描述模块之间的关系，但仍保持较为接近的节奏和措辞。"
        "最后，这一段会继续延展相同的表达框架，从而让段落看起来比较规整。"
    )
    segments = segment_text(raw_text, "auto")
    assert len(segments) >= 2


def test_extract_features_returns_normalized_values() -> None:
    text = "首先，本文从方法设计展开讨论。其次，系统实现部分进一步说明模块关系。综上所述，该方案具有重要意义。"
    features = extract_features(text)
    assert 0 <= features.connector_density <= 1
    assert 0 <= features.generic_phrase_density <= 1
    assert 0 <= features.repetition_density <= 1
    assert features.sentence_count >= 1
    assert features.token_count >= 1

