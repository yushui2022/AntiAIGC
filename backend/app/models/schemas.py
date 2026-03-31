from __future__ import annotations

from enum import Enum

from pydantic import BaseModel, Field


class SegmentMode(str, Enum):
    AUTO = "auto"
    PARAGRAPH = "paragraph"


class ThresholdProfile(str, Enum):
    BALANCED = "balanced"
    CONSERVATIVE = "conservative"
    SENSITIVE = "sensitive"


class ProviderMode(str, Enum):
    LOCAL = "local"
    REMOTE = "remote"


class DetectionRequest(BaseModel):
    rawText: str = Field(min_length=1)
    language: str = Field(default="zh-CN")
    segmentMode: SegmentMode = Field(default=SegmentMode.AUTO)
    thresholdProfile: ThresholdProfile = Field(default=ThresholdProfile.BALANCED)


class FeatureSummary(BaseModel):
    sentenceLengthVariance: float
    connectorDensity: float
    repetitionDensity: float
    genericPhraseDensity: float
    structureRegularity: float
    sentenceCount: int
    tokenCount: int


class SegmentResult(BaseModel):
    segmentId: str
    text: str
    riskScore: float
    reasons: list[str]
    featureSummary: FeatureSummary


class DetectorBreakdown(BaseModel):
    statisticalRisk: float
    styleRisk: float
    finalRisk: float


class DetectionResult(BaseModel):
    overallRisk: float
    segmentResults: list[SegmentResult]
    detectorBreakdown: DetectorBreakdown
    warnings: list[str]
    threshold: float
    thresholdProfile: ThresholdProfile


class ProviderUpsertRequest(BaseModel):
    id: str | None = None
    label: str = Field(min_length=1, max_length=80)
    mode: ProviderMode = Field(default=ProviderMode.LOCAL)
    baseUrl: str = Field(min_length=1)
    modelName: str = Field(min_length=1)
    apiKey: str | None = None
    timeoutSeconds: int = Field(default=30, ge=5, le=180)
    maxOutputTokens: int = Field(default=700, ge=128, le=4096)
    temperature: float = Field(default=0.45, ge=0.0, le=1.5)
    capabilities: list[str] = Field(default_factory=lambda: ["chat", "models"])
    enabled: bool = True


class ProviderTestRequest(BaseModel):
    providerId: str | None = None
    label: str | None = None
    mode: ProviderMode = Field(default=ProviderMode.LOCAL)
    baseUrl: str | None = None
    modelName: str | None = None
    apiKey: str | None = None
    timeoutSeconds: int = Field(default=30, ge=5, le=180)
    maxOutputTokens: int = Field(default=700, ge=128, le=4096)
    temperature: float = Field(default=0.45, ge=0.0, le=1.5)
    capabilities: list[str] = Field(default_factory=lambda: ["chat", "models"])
    enabled: bool = True


class ProviderResponse(BaseModel):
    id: str
    label: str
    mode: ProviderMode
    baseUrl: str
    modelName: str
    apiKeyRef: str | None = None
    timeoutSeconds: int
    maxOutputTokens: int
    temperature: float
    capabilities: list[str]
    enabled: bool


class ProviderTestResult(BaseModel):
    success: bool
    message: str
    models: list[str] = Field(default_factory=list)
    resolvedBaseUrl: str


class StoredProviderConfig(BaseModel):
    id: str
    label: str
    mode: ProviderMode
    baseUrl: str
    modelName: str
    apiKey: str | None = None
    timeoutSeconds: int
    maxOutputTokens: int
    temperature: float
    capabilities: list[str] = Field(default_factory=lambda: ["chat", "models"])
    enabled: bool = True


class StrategyRequest(BaseModel):
    segmentId: str
    originalText: str = Field(min_length=1)
    riskScore: float = Field(ge=0, le=1)
    reasons: list[str] = Field(default_factory=list)
    featureSummary: FeatureSummary


class RevisionSuggestion(BaseModel):
    strategyId: str
    title: str
    rationale: str
    optionalDraft: str | None = None
    caveats: list[str] = Field(default_factory=list)
    diffSummary: list[str] = Field(default_factory=list)


class StrategyResponse(BaseModel):
    segmentId: str
    suggestions: list[RevisionSuggestion]


class RevisionRequest(BaseModel):
    segmentId: str
    originalText: str = Field(min_length=1)
    strategyId: str = Field(min_length=1)
    providerId: str = Field(min_length=1)
    modelName: str | None = None
    userNotes: str | None = None


class RevisionResult(BaseModel):
    segmentId: str
    strategyId: str
    providerId: str
    modelLabel: str
    originalText: str
    revisedText: str
    diffSummary: list[str]
    cautionLabel: str = "需人工核对"

