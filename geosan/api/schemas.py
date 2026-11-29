"""경계 파일: 고치려면 PM에게 먼저 말한다(계약 C1).

웹 API 응답·요청 모델(pydantic v2). FastAPI가 이 모델로 OpenAPI를 만들고 `export-contracts`가
`contracts/openapi.json`에 쓴다. JSON 키는 계약대로 camelCase(별칭), 파이썬 속성은 snake_case.
뒤 단위는 자기 경로 묶음 파일에서 모델을 "추가만" 하고 여기 있는 필드를 바꾸지 않는다.

더하는 변경(2026-10-21 PM 확인): OpportunityCard.scoreDisplay, meta.notEvaluatedCount,
brand.demoLabel.
더하는 변경(2026-11-06 PM 확인, #342): 후보 찾기 응답 칸 — meta.latestIngest, 카드의 들어온
회차·고른 이유·공정 적합도 등, 상세 머리의 같은 칸. 값은 창구(#317)가 채운다.
더하는 변경(2026-11-06 PM 확인, #347): meta.latestIngest.failureReason(찾기 실패 사유 한 줄).
더하는 변경(2026-11-09 PM 확인, #497): ReviewItem.stepOptions·ReviewCheckRequest.stepLabel.
고친 것(2026-10-22 PM 확인, 이슈 #33): Scores의 `E/P/S/R/C` 키를 대문자 별칭으로 고정
(약속 C1과 같음).
바꾼 것(2026-11-06 PM 결정, #356, 계약 v3): 영업 단계에서 INTERESTED 삭제, 관심(찜) 모델
BookmarkRecord·BookmarkRequest·BookmarkResponse 추가, records.bookmark를 그 모양으로.
더하는 변경(2026-11-29 PM 결정, #997): records.learnedFacts(선택 칸)와 그 한 줄 LearnedFactView.
더하는 변경(2026-11-29 PM 결정, #997 2단계): records.memoFacts(선택 칸)와 그 한 줄 MemoFactView.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

from geosan.rules.codes import (
    Certainty,
    CheckDisplay,
    ClassificationCode,
    ContactMethod,
    DatasetKind,
    DiscoverySource,
    FilterState,
    FitLevel,
    JudgmentCheck,
    LearnedFactDecision,
    LostReasonCode,
    NeededStage,
    Opinion,
    ProcessCode,
    Purpose,
    QuestionStatus,
    QuestionTargetKind,
    RelationStatus,
    ReqLevel,
    ReviewItemKind,
    ReviewItemSource,
    ReviewStatus,
    SalesStep,
    SourceGrade,
    SupplyTier,
)
from geosan.rules.codes import (
    OutcomeStatus as SalesOutcomeStatus,
)


class _ApiModel(BaseModel):
    """API 모델 공통 설정.

    응답은 모르는 키를 무시하고(받는 쪽 규칙), 요청은 `_RequestModel`에서 forbid로 조인다.
    """

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="ignore")


class _RequestModel(BaseModel):
    """요청 본문: 모르는 키는 400 (경계 검증, 보안 설계 2겹)."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, extra="forbid")


class ProcessCount(_ApiModel):
    process_code: str
    process_name: str
    count: int


class IndustryCount(_ApiModel):
    industry: str
    count: int


class RegionCount(_ApiModel):
    region: str
    count: int
    # #798: 설정 listFilters.regionPresets 묶음(권역)이면 true, 주소에서 뽑은 시·군이면 false.
    preset: bool = False


class IngestCriteria(_ApiModel):
    """찾기 회차의 조건: 담당자가 고른 공정·지역·산업 (C1 POST /ingest 본문과 같은 이름)."""

    process_codes: list[str]
    regions: list[str]
    industries: list[str]


class LatestIngest(_ApiModel):
    """마지막 찾기 회차 요약 (C1 `meta.latestIngest`, #221·#313·#323).

    목록 머리 "훑어본 ○곳 · 판단 완료 ○곳 · 고른 ○곳 · 조사 ○/○"에 쓴다. 칸에 기본값을 두지 않아
    창구가 회차 행의 값을 빠짐없이 채워야 한다(안 채운 건수가 0으로 보이지 않게).
    """

    batch_id: str
    source_id: str
    started_at: datetime
    finished_at: datetime | None
    status: Literal["RUNNING", "DONE", "FAILED"]
    criteria: IngestCriteria | None = Field(description="조건 없이 돌린 회차는 null")
    new_count: int = Field(description="목록에 새로 들어온 회사 수")
    merge_candidate_count: int = Field(description='이름이 비슷해 "확인 필요"로 남은 수')
    research_done_count: int = Field(description="새 회사 가운데 자동 조사를 끝낸 수")
    scanned_count: int = Field(description="파일·조회에서 지역으로 추려 합친 회사 수")
    judged_count: int = Field(description="AI가 판단을 끝낸 수")
    picked_count: int = Field(description="AI가 고른 수")
    judge_pending_count: int = Field(description="AI 한도에 걸려 판단이 남은 수")
    web_search_used: bool
    web_candidate_count: int
    web_dropped_count: int = Field(
        description="채용·유료 사이트 결과, 출처 없음, 홈페이지 미확인으로 버린 수"
    )
    web_from_cache: bool
    web_skipped_reason: Literal["DAILY_LIMIT", "DISABLED"] | None
    complex_list_skipped_reason: Literal["DAILY_LIMIT", "SOURCE_ERROR", "DISABLED"] | None
    failure_reason: str | None = Field(
        description="찾기가 실패했을 때의 사유 한 줄(쉬운 말). 실패가 아니면 null (C1, #347)"
    )
    estimated_usd: float | None = Field(
        description="접수 때 예상 금액(달러). 이 칸이 생기기 전의 옛 회차는 null (C1, #549)"
    )
    actual_usd: float = Field(
        description="이 회차의 AI 판단·웹 검색·새 회사 자동 조사에 실제로 든 금액(달러) (C1, #549)"
    )


class BucketCounts(_ApiModel):
    """목록의 묶음별 건수(#610·#675). 키는 계약 C0 `contactBucket`의 대문자 코드 그대로다."""

    evidence_ready: int = Field(alias="EVIDENCE_READY")
    evidence_some: int = Field(alias="EVIDENCE_SOME")
    no_homepage: int = Field(alias="NO_HOMEPAGE")
    not_researched: int = Field(alias="NOT_RESEARCHED")
    closed: int = Field(alias="CLOSED")


class Meta(_ApiModel):
    """성공 응답 meta. 목록·상세·기록이 공통으로 쓴다."""

    updated_at: datetime | None = None
    has_virtual_data: bool = False
    dataset_kind: DatasetKind | None = None
    previous_value: dict[str, Any] | None = Field(
        default=None, description="동시 수정 때 이전 값(기록 종류별 객체)"
    )
    reevaluated: bool | None = None
    evaluated_as_new: bool | None = None
    total: int | None = None
    process_counts: list[ProcessCount] | None = None
    industry_counts: list[IndustryCount] | None = None
    region_counts: list[RegionCount] | None = None
    not_evaluated_count: int | None = Field(
        default=None, description="최신 FULL 묶음 뒤에 투입되어 아직 목록에 없는 기회 수"
    )
    latest_ingest: LatestIngest | None = Field(
        default=None, description="마지막 찾기 회차 요약. 한 번도 안 찾았으면 null (C1, #342)"
    )
    bucket_counts: BucketCounts | None = Field(
        default=None,
        description="목록에서 거른 조건 안의 묶음별 건수(#610). 쪽 넘김과 무관하고 합은 total",
    )
    bookmarked_count: int | None = Field(
        default=None,
        description=(
            "목록 대상 안에서 관심으로 켜 둔 기회 수(#675). 다른 거르기 조건과 무관하다. "
            "목록 머리 '관심 기업 ○곳' 링크용"
        ),
    )


class Envelope[DataT](_ApiModel):
    """성공 응답 `{ data, meta }`."""

    data: DataT
    meta: Meta = Field(default_factory=Meta)


class ErrorField(_ApiModel):
    path: str
    message: str
    line: int | None = None


class ErrorBody(_ApiModel):
    message: str = Field(description="쉬운 한국어")
    next_action: str
    ref: str = Field(description="로그 대조용 짧은 식별자")
    kind: str | None = Field(default=None, description="화면 분기용(비노출)")
    fields: list[ErrorField] | None = None
    retry_after_seconds: int | None = None


class ErrorResponse(_ApiModel):
    """오류 응답 `{ error: { message, nextAction, ref, kind?, fields? } }` (계약 3장)."""

    error: ErrorBody


class RecordMeta(_ApiModel):
    """기록마다 붙는 동시 수정 정보."""

    version: int
    updated_by: str = Field(description="staffKey")
    updated_at: datetime


# ---------------------------------------------------------------------------
# GET /config/ui
# ---------------------------------------------------------------------------


class StaffEntry(_ApiModel):
    key: str
    display_name: str


class Brand(_ApiModel):
    logo_url: str | None = None
    brand_name: str
    color_primary: str
    demo_label: str | None = None


class RecordsUi(_ApiModel):
    approval_enabled: bool
    note_max_length: int
    cancel_by_any_staff: bool = False
    # #691: 한 통화에 보이는 통화 내용 질문 수(설정 records.questionsPerContact 그대로).
    questions_per_contact: int


class ExportUi(_ApiModel):
    xlsx_enabled: bool = Field(description="false면 화면이 [엑셀 내려받기] 단추를 숨긴다(#217)")


class ResearchUi(_ApiModel):
    ai_enabled: bool = Field(
        description="조사용 AI(근거 추출)를 지금 부를 수 있는 설정인지. false면 화면이 "
        "[다시 조사]를 잠근다(#719). 모드·모델·키 같은 낱값은 싣지 않는다"
    )


class AssistantUi(_ApiModel):
    """영업 비서(#680) 화면 설정. enabled가 false면 질문 칸 대신 안내 한 줄, [통화 준비]는 숨김."""

    enabled: bool = Field(
        description="llm.salesRecordsEnabled가 true이고 llm.mode가 EXTERNAL일 때만 true"
    )
    question_max_length: int | None = Field(description="설정 assistant 묶음이 없으면 null")


class IngestProcessOption(_ApiModel):
    code: ProcessCode
    name: str


class IngestRegionGroup(_ApiModel):
    """#798 새 후보 찾기 권역 하나. regions는 ingestOptions.regions 안의 값이다."""

    label: str
    regions: list[str]


class DataBasisItem(_ApiModel):
    """#798 "자료 기준" 줄 하나. 자료가 없는 종류는 싣지 않는다."""

    kind: Literal["FACTORY_FILE", "FACTORY_LOOKUP", "WATER_LIST", "AI_JUDGMENT"]
    as_of: date


class IngestOptions(_ApiModel):
    processes: list[IngestProcessOption]
    regions: list[str]
    industries: list[str]
    # #798: 설정 ingestion.regionGroups 그대로. 없으면 빈 배열.
    region_groups: list[IngestRegionGroup] = Field(default_factory=list)
    # #798: 새 후보 찾기 안 "자료 기준" 줄(저장된 행의 날짜만, 외부 호출 없음).
    data_basis: list[DataBasisItem] = Field(default_factory=list)


class MaterialOption(_ApiModel):
    """#958 거산 처리 소재 하나(코드·쉬운 말)."""

    code: str
    name: str


class CurrentStaff(_ApiModel):
    """계정 방식에서 지금 로그인한 사람(#754). 표시 이름은 첫 로그인 설정 전이면 null."""

    key: str
    display_name: str | None
    can_record: bool
    setup_required: bool


class HandoffTeamView(_ApiModel):
    """#853 전달 사항 받는 역할 묶음 하나(설정 handoffTeams)."""

    key: str
    label: str
    staff_keys: list[str]


class ConfigUi(_ApiModel):
    staff: list[StaffEntry]
    brand: Brand
    classification_labels: dict[str, str] = Field(description="11분기 코드 → 쉬운 말(규칙 설정)")
    active_dataset_kind: DatasetKind
    access_protection_enabled: bool
    rule_version: str
    records: RecordsUi
    ingest_options: IngestOptions
    export: ExportUi
    assistant: AssistantUi
    distance_filter_presets_km: list[float] = Field(
        description="목록 거리 범위 선택지(km). 설정 distanceFilterPresetsKm 그대로(#666)"
    )
    research: ResearchUi
    material_options: list[MaterialOption] = Field(
        default_factory=list,
        description=(
            "거산 처리 소재(활성 역량 파일 materialCodes를 공정 순서로 합침, #958). "
            "상세 소재 [고치기]와 꼬리 질문 소재 보기의 선택지"
        ),
    )
    current_staff: CurrentStaff | None = Field(
        default=None, description="계정 방식에서 지금 로그인한 사람(#754). 공용 방식이면 null"
    )
    operations_staff_keys: list[str] = Field(
        default_factory=list,
        description=(
            "운영 관리 화면·운영 알림을 받는 담당자 키(설정 operations.staffKeys, #799). "
            "화면은 지금 담당자가 이 안에 있을 때만 메뉴를 보인다. 권한은 서버가 판단한다"
        ),
    )
    handoff_teams: list[HandoffTeamView] = Field(
        default_factory=list,
        description=(
            "전달 사항을 받는 역할 묶음(설정 handoffTeams, #853). staffKeys는 실제로 받을 수 있는 "
            "기록 담당자만. 받을 사람이 없는 묶음은 빼고 보낸다. 비어 있으면 화면은 사람별로 고른다"
        ),
    )


# ---------------------------------------------------------------------------
# GET /opportunities (S1 카드)
# ---------------------------------------------------------------------------


class Blocker(_ApiModel):
    text: str
    blocks_approval: bool


class OpinionRecord(RecordMeta):
    opinion: Opinion | None = None
    reason: str | None = None
    memo: str | None = None


class BookmarkRecord(RecordMeta):
    """관심(찜) 표시의 최신 값(#356). 한 번도 켠 적이 없으면 records.bookmark가 null이다."""

    active: bool


class CardOutcome(_ApiModel):
    """카드용 최신 영업 단계만 공개한다(2026-11-04 PM 결정 #242).

    #976(PM 결정 2026-11-28): 관심 기업 줄이 다음 일정을 보이도록 일정 날짜와 일정 할 일 한 줄을
    더한다. 상세 records.outcome의 같은 칸과 같은 값이고 영업 메모 글이 아니다.
    """

    status: SalesOutcomeStatus
    next_schedule_at: date | None = Field(
        default=None, description="#976 최신 영업 기록의 다음 일정 날짜. 일정이 없으면 null"
    )
    next_schedule_note: str | None = Field(
        default=None, description="#976 다음 일정 할 일 한 줄. 일정이 없으면 null"
    )


class CardContactByMethod(_ApiModel):
    """#976 목록 한 줄의 방법별 접촉 시도 수. 세 값의 합이 contactCount다."""

    call: int = 0
    email: int = 0
    visit: int = 0


class CardRecords(_ApiModel):
    opinion: OpinionRecord | None = None
    bookmark: BookmarkRecord | None = Field(
        default=None, description="관심 표시의 최신 값. 한 번도 켠 적 없으면 null (#356)"
    )
    outcome: CardOutcome | None = Field(
        default=None, description="최신 영업 단계. 기록 없으면 null"
    )


ScoreState = Literal["CONFIRMED", "PENDING", "NONE"]
ResearchState = Literal[
    "RUNNING", "NOT_FOUND", "READ_FAILED", "NOT_TRIED", "NO_SCORE_EVIDENCE", "LIMIT_SKIPPED"
]


class FactoryProfile(_ApiModel):
    """공장 등록 정보(C1, #573). 순서·점수·분류에는 쓰지 않는다."""

    raw_materials: str | None = Field(default=None, description="원자재. 예: 강판, SUS")
    employee_count: int | None = Field(
        default=None,
        description="공장 등록 때 적은 종업원 수. 갱신되지 않을 수 있어 언제나 추정으로 보인다",
    )
    scale: str | None = Field(default=None, description="공장 규모. 예: 소기업")
    industry_name: str | None = Field(
        default=None, description="공장 등록 업종명(#617). 예: 절삭가공 및 유사처리업"
    )
    file_date: date = Field(description="팩토리온 자료 기준일")


# 근거 상태 묶음(#675, PM 결정 2026-11-13). #610의 NOW·CHECK·LATER와 옛 이유 값은 내보내지 않는다.
ContactBucket = Literal[
    "EVIDENCE_READY", "EVIDENCE_SOME", "NO_HOMEPAGE", "NOT_RESEARCHED", "CLOSED"
]
BucketBasis = Literal[
    "EXCLUDED_OPINION",
    "REQUIRED_FAILED",
    "EXISTING_CUSTOMER",
    "CLOSED_OR_HOLD",
    "EVIDENCE_ENOUGH",
    "EVIDENCE_FEW",
    "HOMEPAGE_ONLY",
    "HOMEPAGE_NOT_FOUND",
    "RESEARCH_NOT_RUN",
]


class RankAdjust(_ApiModel):
    """영업 결과로 묶음 안 순서를 올리거나 내린 근거(#610). 읽을 때 계산하고 저장하지 않는다.

    약속 C6에 이름만 있는 `eval_rank_adjustment`(사람이 순위를 고치는 표)와 뜻이 다르다.
    """

    level: int = Field(description="조정 단계. 양수는 위로, 음수는 아래로, 0은 그대로")
    process_code: str
    process_name: str
    industry: str
    won_count: int = Field(description="같은 공정·산업군에서 기간 안에 성사한 다른 회사 수")
    lost_count: int = Field(description="같은 기준의 거절 가운데 설정에 적힌 이유로 센 회사 수")
    counted_lost_reasons: list[LostReasonCode] = Field(
        description="센 거절에 실제로 나온 이유 코드"
    )
    window_days: int


class PreferenceAdjust(_ApiModel):
    """#943 관리자가 승인한 담당자 선호에 맞아 "근거 있음" 묶음 안에서 올린 근거.

    저장하지 않고 목록을 읽을 때 계산한다.
    """

    pref_id: str
    kind: Literal["PROCESS_INDUSTRY", "DISTANCE"]
    process_code: str | None = None
    process_name: str | None = None
    industry: str | None = None
    distance_km: float | None = None
    approved_at: datetime
    expires_at: datetime


class OpportunityCard(_ApiModel):
    distance_km: float | None = None
    score_state: ScoreState
    relation_status: RelationStatus
    region: str | None = None
    industries: list[str] = Field(default_factory=list)
    process_codes: list[str] = Field(default_factory=list)
    confirmed_process_codes: list[str] = Field(
        default_factory=list,
        description="#659 processCodes 가운데 확정된 공정만(사례 파일·담당자). 카드 공정 꼬리표",
    )
    proposed_process_count: int = Field(
        default=0, description="#659 processCodes 가운데 아직 확정되지 않은(AI 제안) 공정 수"
    )
    check_points: list[str] = Field(
        default_factory=list,
        description="#659 필수조건 가운데 확인 전인 조건(평가 기록의 사실만)",
    )
    core_evidence_gaps: list[str] = Field(
        default_factory=list,
        description="#659 핵심 근거를 다시 확인해야 하는 이유(평가 기록의 사실만)",
    )
    check_kinds: list[Literal["PROCESS", "MATERIAL", "REQUIREMENT", "COMPANY_FILTER"]] = Field(
        default_factory=list,
        description="#659 checkPoints 각 줄의 종류(같은 순서·같은 개수). 카드가 낱말로 줄일 때",
    )
    contact_count: int = 0
    contact_by_method: CardContactByMethod = Field(
        default_factory=CardContactByMethod,
        description="#976 방법별 접촉 시도 수(취소된 행 제외). 상세 records.contactCount와 같은 값",
    )
    last_contact_at: date | None = Field(
        default=None,
        description="#976 가장 늦은 접촉 날짜. 상세 records.lastContactAt과 같은 값, 없으면 null",
    )
    sales_step: SalesStep | None = Field(default=None, description="#607 세부 단계")
    opp_id: str
    rank: int
    title: str = Field(description="기업 · 기회 이름")
    classification_code: ClassificationCode
    core_evidence_recheck: bool = False
    score_s: float | None = None
    score_display: str = Field(
        description=(
            "'<E>점 · <n>/<전체>'(예: '77점 · 7/8'), 판정 0개면 '--', "
            "소개서 묶음이면 '참고 ' 접두(예: '참고 50점 · 3/8') "
            "(BR10.2, PM 결정 2026-10-28 #180)"
        )
    )
    reason: str
    blocker: Blocker
    next_action: str
    records: CardRecords = Field(default_factory=CardRecords)
    stage: int | None = Field(default=None, ge=1, le=6)
    is_virtual: bool
    is_recontact: bool = False
    recontact: dict[str, Any] | None = None
    eval_id: str
    reevaluated: bool = False
    dataset_kind: DatasetKind
    # 후보 찾기(#221, C1). 값은 창구(#317)가 회사 행에서 채운다.
    ingest_batch_id: str | None = Field(
        default=None, description="이 회사가 들어온 찾기 회차. 사례 파일 투입은 null"
    )
    ingested_at: datetime | None = Field(default=None, description="들어온 시각")
    is_new_in_latest_batch: bool = Field(
        default=False, description='마지막 찾기 회차에 들어온 회사면 true("이번에 들어옴")'
    )
    discovery_source: DiscoverySource = Field(
        default=DiscoverySource.CASE_FILE, description="회사가 목록에 들어온 길 (C1, #342)"
    )
    discovery_source_url: str | None = None
    registry_status: Literal["FOUND", "NOT_FOUND"] | None = Field(
        default=None, description="공공 등록 자료에서 확인됐는지. 웹에서 찾은 회사만 값이 있다"
    )
    fit_level: FitLevel | None = Field(
        default=None, description="AI가 본 공정 적합도. 점수 전 회사의 순서에만 쓴다"
    )
    pick_reason: str | None = Field(default=None, description="AI가 고른 이유 한 줄")
    fit_basis: Literal["PRODUCT", "HOMEPAGE"] | None = Field(
        default=None,
        description=(
            "적합도를 무엇으로 정했나(#793): PRODUCT = 공장 등록 생산품, "
            "HOMEPAGE = 조사가 읽은 홈페이지. 적합도가 없으면 null"
        ),
    )
    previous_fit_level: FitLevel | None = Field(
        default=None,
        description="홈페이지로 처음 다시 정하기 직전의 생산품 기준 적합도(#793). 아니면 null",
    )
    own_plating_line_suspected: bool = Field(
        default=False,
        description="표면처리를 직접 하는 회사일 수 있음 (#319). 자동으로 빼지 않는다",
    )
    own_plating_line_basis: str | None = Field(default=None, description="그 표시의 근거 한 줄")
    supply_tier: SupplyTier | None = Field(
        default=None,
        description=(
            "공급망 위치 AI 추정(#860): TIER2_3 = 2·3차 가공업체, TIER1 = 1차 완성품·조립 업체, "
            "UNKNOWN = 판단 못 함. 판단 전이면 null. 목록에서 빼지 않는다"
        ),
    )
    supply_tier_basis: str | None = Field(default=None, description="공급망 위치의 근거 한 줄")
    supply_tier_source: Literal["PRODUCT", "HOMEPAGE"] | None = Field(
        default=None,
        description=(
            "공급망 위치를 무엇으로 정했나: PRODUCT = 공장 자료 생산품으로 따로 판단, "
            "HOMEPAGE = 조사가 읽은 홈페이지"
        ),
    )
    factory_profile: FactoryProfile | None = Field(
        default=None,
        description="팩토리온 공장조회에서 붙인 공장 등록 정보(#573). 맞는 공장이 없으면 null",
    )
    research_state: ResearchState | None = Field(
        default=None,
        description=(
            "점수가 아직 없는 찾은 회사의 조사 상태(#596). 카드는 RUNNING이면 '조사 중', "
            "나머지는 '조사 중단'. 점수가 있거나 사례 파일 회사면 null"
        ),
    )
    # 추천 목록 묶음(#610, 근거 상태로 바꿈 #675, C1). 저장하지 않고 목록을 읽을 때 계산한다.
    # 모든 정렬에서 준다.
    bucket: ContactBucket = Field(
        description="근거 있음 / 근거 조금 / 홈페이지 없음 / 조사 전 / 끝난 회사"
    )
    bucket_basis: BucketBasis = Field(description="그 묶음에 든 이유 하나")
    rank_adjust: RankAdjust | None = Field(
        default=None,
        description=(
            "같은 공정·산업군의 최근 성사·거절로 정한 조정. '근거 있음' 묶음 카드에만 준다(#675). "
            "표본이 설정 기준보다 적거나 공정·산업군이 없으면 null"
        ),
    )
    preference_adjust: PreferenceAdjust | None = Field(
        default=None,
        description="#943 승인한 담당자 선호에 맞아 한 단계 올린 근거. '근거 있음' 묶음에만",
    )
    explore_slot: bool = Field(
        default=False,
        description="#943 안전장치: 근거 있음 위쪽 자리가 선호로 찼을 때 남긴 선호 밖 회사 자리",
    )


# ---------------------------------------------------------------------------
# GET /opportunities/{oppId} (S2 상세)
# ---------------------------------------------------------------------------


class DetailHeader(_ApiModel):
    score_state: ScoreState
    research_state: ResearchState | None = Field(
        default=None,
        description="카드와 같은 조사 상태(#596). 상세는 '조사 중단 · 이유' 꼬리표로 보인다",
    )
    relation_confirmed_at: date | None
    relation_confirmed_by: str | None
    homepage_status: Literal["AI_FOUND", "NEEDS_CONFIRMATION", "CONFIRMED", "NOT_FOUND"] | None = (
        None
    )
    homepage_confidence: float | None = Field(
        default=None, description="0~1. AI가 찾았을 때만 (C1, #331)"
    )
    homepage_source: Literal["AI", "STAFF", "CASE_FILE"] | None = Field(
        default=None, description="홈페이지 주소를 누가 정했나: AI·담당자·사례 파일 (C1, #331)"
    )
    homepage_page_kind: Literal["BLOG", "SNS", "SHOP", "PUBLIC_PAGE"] | None = Field(
        default=None,
        description=(
            "저장된 주소가 공식 홈페이지가 아니라 대신 찾은 공개 페이지일 때 그 종류"
            "(회사 블로그·SNS·쇼핑몰·공공 페이지). "
            "이때 homepageStatus는 NEEDS_CONFIRMATION (C1, #511)"
        ),
    )
    homepage_closed_reason: str | None = Field(
        default=None,
        description=(
            "조사가 홈페이지를 닫힌 것으로 본 이유('호스팅 만료'·'빈 페이지'). "
            "이때 homepageStatus는 NOT_FOUND (C1, #793)"
        ),
    )
    # 후보 찾기(#221, C1 "카드·상세에 더하는 칸"). 카드와 같은 이름·뜻.
    discovery_source: DiscoverySource = Field(
        default=DiscoverySource.CASE_FILE, description="회사가 목록에 들어온 길 (C1, #342)"
    )
    discovery_source_url: str | None = None
    registry_status: Literal["FOUND", "NOT_FOUND"] | None = Field(
        default=None, description="공공 등록 자료에서 확인됐는지. 웹에서 찾은 회사만 값이 있다"
    )
    fit_level: FitLevel | None = Field(
        default=None, description="AI가 본 공정 적합도. 점수 전 회사의 순서에만 쓴다"
    )
    pick_reason: str | None = Field(default=None, description="AI가 고른 이유 한 줄")
    fit_basis: Literal["PRODUCT", "HOMEPAGE"] | None = Field(
        default=None,
        description=(
            "적합도를 무엇으로 정했나(#793): PRODUCT = 공장 등록 생산품, "
            "HOMEPAGE = 조사가 읽은 홈페이지. 적합도가 없으면 null"
        ),
    )
    previous_fit_level: FitLevel | None = Field(
        default=None,
        description="홈페이지로 처음 다시 정하기 직전의 생산품 기준 적합도(#793). 아니면 null",
    )
    own_plating_line_suspected: bool = Field(
        default=False,
        description="표면처리를 직접 하는 회사일 수 있음 (#319). 자동으로 빼지 않는다",
    )
    own_plating_line_basis: str | None = Field(default=None, description="그 표시의 근거 한 줄")
    supply_tier: SupplyTier | None = Field(
        default=None,
        description=(
            "공급망 위치 AI 추정(#860): TIER2_3 = 2·3차 가공업체, TIER1 = 1차 완성품·조립 업체, "
            "UNKNOWN = 판단 못 함. 판단 전이면 null. 목록에서 빼지 않는다"
        ),
    )
    supply_tier_basis: str | None = Field(default=None, description="공급망 위치의 근거 한 줄")
    supply_tier_source: Literal["PRODUCT", "HOMEPAGE"] | None = Field(
        default=None,
        description=(
            "공급망 위치를 무엇으로 정했나: PRODUCT = 공장 자료 생산품으로 따로 판단, "
            "HOMEPAGE = 조사가 읽은 홈페이지"
        ),
    )
    factory_profile: FactoryProfile | None = Field(
        default=None,
        description="팩토리온 공장조회에서 붙인 공장 등록 정보(#573). 맞는 공장이 없으면 null",
    )
    industries: list[str] = Field(default_factory=list)
    industries_source: str | None = None
    address: str
    distance_km: float | None = None
    main_phone: str | None = None
    # #980: FACTORYON = 팩토리온 공장조회 전화번호, MANUAL = 담당자가 [고치기]로 적음(또는 지움).
    main_phone_source: Literal["HOMEPAGE", "CSV", "FACTORYON", "MANUAL"] | None = None
    main_phone_source_url: str | None = None
    main_phone_confirmed_at: datetime | None = None
    main_phone_confirmed_by: str | None = None
    # #980: 회사 대표명. REGISTRY = 공장등록 조회, MANUAL = 담당자 입력. 밖으로 내보내지 않는다.
    representative_name: str | None = None
    representative_name_source: Literal["REGISTRY", "MANUAL"] | None = None
    summary_line: str | None = None
    highlights: list[str] = Field(default_factory=list, max_length=3)
    researched_at: datetime | None = None
    research_source: Literal["AI", "CASE_FILE"] | None = None
    research_stale: bool = False
    research_suggest_again: bool = Field(
        default=False,
        description="관심 회사이고 AI 조사한 지 설정 일수보다 오래됨 → 다시 조사 제안(#677)",
    )
    title: str
    customer_name: str
    opportunity_item: str
    relation_status: RelationStatus
    relation_note: str | None = Field(default=None, description="예: 기존 (2024년 아연도금 견적)")
    purpose: Purpose
    owner: str | None = None
    classification_code: ClassificationCode
    core_evidence_recheck: bool = False
    score_display: str = Field(
        description=(
            "'<E>점 · <n>/<전체>'(예: '77점 · 7/8'), 판정 0개면 '--', "
            "소개서 묶음이면 '참고 ' 접두(예: '참고 50점 · 3/8') "
            "(BR10.2, PM 결정 2026-10-28 #180)"
        )
    )
    is_virtual: bool
    dataset_kind: DatasetKind
    is_recontact: bool = False
    homepage_url: str | None = Field(
        default=None,
        description=(
            "상대 회사 공개 홈페이지 뿌리 주소. 근거 출처(sourceRef)의 주소에서 가장 많이 나온 "
            "뿌리(scheme+host)를 쓴다. 주소 있는 근거가 없으면 null(더하는 변경 2026-10-27, #176)"
        ),
    )


class Question(_ApiModel):
    question_id: str
    text: str
    target_kind: QuestionTargetKind
    target_id: str
    current_value: str | None = None
    effect_if_answered: str
    status: QuestionStatus
    requested_by: str | None = None
    requested_at: datetime | None = None
    due_at: str | None = None
    overdue: bool = False
    reply_text: str | None = None
    replied_at: str | None = None
    replied_by: str | None = None
    linked_opp_ids: list[str] = Field(default_factory=list)
    is_user_added: bool = False


class Reasons(_ApiModel):
    reason: str
    next_action: str
    questions: list[Question] = Field(default_factory=list)


class RequirementCheckView(_ApiModel):
    req_id: str
    name: str
    req_level: ReqLevel
    needed_stage: NeededStage
    due_at: str | None = None
    capability_status: ReviewStatus | None = Field(
        default=None, description="대조한 거산 값의 검수 상태. 대조 대상 없으면 null"
    )
    result: CheckDisplay
    reason: str


class ApprovalEligibility(_ApiModel):
    eligible: bool
    reason: str
    readiness_checked: bool
    readiness_needs_recheck: bool
    allowed_purposes: list[str] = Field(default_factory=list)


class ProcessLinkView(_ApiModel):
    link_id: str
    process_code: str
    process_name: str | None = None
    applied_material: str | None = None
    result: FilterState | None = None
    reason: str | None = None


class EvidenceView(_ApiModel):
    evidence_id: str
    source_grade: SourceGrade
    certainty: Certainty
    is_llm_proposed: bool
    quote: str
    source_ref: str
    occurred_at: str | None = None
    subject: str


class ScoreItemView(_ApiModel):
    item_code: str
    label: str
    state: str
    weight: int
    match_rate: float | None = None
    certainty: float | None = None
    decay: float | None = None
    score: int | None = None
    fact_judged: str | None = None
    summary: str | None = Field(
        default=None, description="상세용 쉬운 요약(더하는 변경 2026-10-26, #139). 없으면 null"
    )
    evidence_ids: list[str] = Field(
        default_factory=list,
        description=(
            "이 항목 판정에 쓴 근거 ID 목록(evidence[].evidenceId와 같은 값, 정렬). "
            "요약 줄 끝 출처를 원문 링크로 잇는 데 쓴다(더하는 변경 2026-10-27, #176)"
        ),
    )


class Scores(_ApiModel):
    """점수 영역. 다섯 점수 키는 약속 C1·화면 예시대로 대문자 `E/P/S/R/C`다.

    공통 camelCase 변환(to_camel)이 한 글자 키를 소문자로 바꾸므로 별칭을 직접 고정한다
    (2026-10-22 PM 확인, 이슈 #33).
    """

    E: int = Field(alias="E")
    P: int = Field(alias="P")
    S: float | None = Field(alias="S")
    R: int = Field(alias="R")
    C: float = Field(alias="C")
    items: list[ScoreItemView]
    rule_version: str
    dataset_kind: DatasetKind
    batch_id: str
    evaluated_at: datetime


class ContactCount(_ApiModel):
    total: int = 0
    call: int = 0
    email: int = 0
    visit: int = 0


class KnownSalesAnswer(_ApiModel):
    question_id: str
    question: str
    answer_id: str
    answer: str
    at: date
    by: str


class SalesStepView(_ApiModel):
    """#607 상세 records.salesStep. 세부 단계·알아낸 것·아직 모르는 질문."""

    code: SalesStep | None = None
    since: date | None = None
    overridden: bool = False
    known: list[KnownSalesAnswer] = Field(default_factory=list)
    open_questions: list[str] = Field(default_factory=list)


class AdviceLine(_ApiModel):
    """#742 남긴 피드백 한 줄(rec_note kind ADVICE). 회사 보고서 "영업 방향"이 이 값만 싣는다."""

    note_id: str
    text: str
    at: datetime
    by: str


class CallPrepNote(_ApiModel):
    """#750 가장 최근 다음 통화 준비(rec_note kind CALL_PREP) 한 행. 글을 줄바꿈으로 나눈 줄."""

    note_id: str
    lines: list[str]
    at: datetime
    by: str


class HandoffNote(_ApiModel):
    """#771 전달 사항 한 행(rec_note kind HANDOFF). 상세 맨 위 노란 칸·포스트잇이 쓴다."""

    note_id: str
    text: str
    from_: str = Field(alias="from")
    # 받는 사람 키. 역할 묶음으로 보낸 전달 사항(#853)이면 빈 글자이고 to_team이 채워진다.
    to: str
    to_team: str | None = None
    at: datetime
    confirmed_at: datetime | None = None
    confirmed_by: str | None = None


class HandoffConfirmResponse(_ApiModel):
    note_id: str
    confirmed_at: datetime
    confirmed_by: str


class LearnedFactView(_ApiModel):
    """#997 통화로 알아낸 것 한 줄(상세 records.learnedFacts, 계약 C1).

    대상 질문(단계별 사실 질문)의 지금 답과, 그 답을 기업 정보에 올릴지에 대한 담당자 결정이다.
    결정 전이면 decision·decidedAt·decidedBy가 null이다.
    answerId·answer는 기업 정보에 보일 값이다(담당자가 고쳤으면 고친 보기, 아니면 들은 답).
    heardAnswerId·heardAnswer는 통화에서 들은 답 그대로다.
    """

    question_id: str
    question: str
    keyword: str | None = None
    answer_id: str
    answer: str
    corrected: bool = False
    heard_answer_id: str
    heard_answer: str
    day: date
    method: ContactMethod | None = None
    # 그 접촉의 활동 이력 줄 번호(/activity recordKind OUTCOME · recordId와 같은 값).
    record_id: str
    staff_key: str
    staff_name: str | None = None
    decision: LearnedFactDecision | None = None
    decided_at: datetime | None = None
    decided_by: str | None = None


class MemoFactView(_ApiModel):
    """#997 2단계: 메모 글에서 뽑아 담당자가 확인해 올린 사실 한 줄(records.memoFacts, 계약 C1).

    지금 올라 있는(SHOWN) 사실만 싣는다. 근거 메모가 취소되면 싣지 않는다.
    sourceRecordKind·sourceRecordId는 활동 이력(/activity) 줄의 recordKind·recordId와 같은 값이다.
    """

    fact_key: str
    text: str
    source_record_kind: Literal["NOTE", "OUTCOME"]
    source_record_id: str
    # 근거 기록의 날짜: 접촉이면 접촉 날짜(없으면 저장한 날), 메모면 저장한 날(한국 날짜).
    day: date
    # 지금 글이 처음 올린 글과 다르면 true.
    edited: bool = False
    # 마지막으로 정한 담당자와 시각.
    staff_key: str
    staff_name: str | None = None
    decided_at: datetime


class DetailRecords(_ApiModel):
    contact_count: ContactCount = Field(default_factory=ContactCount)
    sales_step: SalesStepView = Field(default_factory=SalesStepView)
    # #674: 취소 안 된 접촉 시도 가운데 가장 늦은 접촉 날짜. 접촉이 없으면 None.
    last_contact_at: date | None = None
    opinion: OpinionRecord | None = None
    bookmark: BookmarkRecord | None = None
    approval: dict[str, Any] | None = None
    outcome: dict[str, Any] | None = None
    # #742: 취소하지 않은 남긴 피드백, 최근 것부터.
    advice: list[AdviceLine] = Field(default_factory=list)
    # #750: 취소하지 않은 가장 최근 다음 통화 준비. 없으면 None.
    call_prep: CallPrepNote | None = None
    # #771: 전달 사항(확인 전이 먼저, 최근 것부터 최대 10개).
    handoffs: list[HandoffNote] = Field(default_factory=list)
    # #997: 통화로 알아낸 것(대상 질문의 지금 답)과 올릴지에 대한 담당자 결정. 질문 파일 순서.
    learned_facts: list[LearnedFactView] = Field(default_factory=list)
    # #997 2단계: 메모 글에서 뽑아 담당자가 확인해 올린 사실. 처음 올린 것이 최근인 것부터.
    memo_facts: list[MemoFactView] = Field(default_factory=list)


class ReviewItemNote(_ApiModel):
    """자료 줄에 붙은 최신 자료 조사 메모(#259). 영업 메모와 같은 내부 전용 취급이다."""

    text: str
    by: str
    at: datetime


class ReviewItem(_ApiModel):
    item_id: str
    kind: ReviewItemKind
    source: ReviewItemSource
    text: str
    target_label: Literal["상대 회사", "거산"] | None = None
    checked: bool = False
    checked_by: str | None = None
    checked_at: datetime | None = None
    reply_text: str | None = None
    replied_at: str | None = None
    replied_by: str | None = None
    step_options: list[str] | None = Field(
        default=None, description="AI 점수 제안의 허용 단계 이름. 다른 검토사항은 null(#497)"
    )
    note: ReviewItemNote | None = Field(
        default=None, description="자료 줄에 붙은 최신 자료 조사 메모. 다른 줄은 null(#259)"
    )


# 검토사항 줄에 적는 글([답 적기], 자료 줄 메모 #259)의 글자 상한. 약속 C1의 값이다.
REVIEW_TEXT_MAX_LENGTH = 500


class QuestionReplyRequest(_RequestModel):
    reply_text: str = Field(min_length=1, max_length=REVIEW_TEXT_MAX_LENGTH, strict=True)
    replied_at: date


class QuestionReplyResponse(_ApiModel):
    question_id: str
    reply_text: str
    replied_at: date
    replied_by: str


class ReviewCheckRequest(_RequestModel):
    checked: bool = Field(strict=True)
    eval_id: str = Field(min_length=1)
    step_label: str | None = Field(
        default=None,
        strict=True,
        description="AI 점수 제안의 고칠 단계. 생략하면 그대로 확정(#497)",
    )


class ReviewCheckResponse(_ApiModel):
    item_id: str
    checked: bool
    checked_by: str
    checked_at: datetime


class DetailMapPoint(_ApiModel):
    """#803 상세 작은 지도의 점. 대시보드 지도(center·lat·lng)와 같은 이름."""

    lat: float
    lng: float


class DetailMap(_ApiModel):
    """#803 상세 "한눈에" 작은 지도. 좌표만 싣는다(이름·주소·대표번호·메모 없음)."""

    center: DetailMapPoint = Field(description="설정 geosan 좌표(대시보드 지도와 같은 값)")
    company: DetailMapPoint = Field(
        description="저장된 공공좌표(CSV·JUSO·MANUAL). 네이버 실시간 보완 좌표는 싣지 않는다(#222)"
    )


class ScoreChangeItem(_ApiModel):
    """#942 지난 평가와 점수·상태가 다른 항목 한 줄."""

    item_code: str
    label: str
    before: int | None = None
    after: int | None = None
    fact_judged: str | None = Field(
        default=None, description='지금 평가의 판정 요지. 예 "통화에서 확인(11/20) · 견적 요청"'
    )


class ScoreChangeRecord(_ApiModel):
    """#942 앞 평가와 바뀐 평가 사이에 남긴 기록. 영업 메모 원문은 넣지 않는다."""

    at: datetime
    kind: Literal["CHANGE", "RELATION_CONFIRMED", "CONTACT_ATTEMPT"]
    method: str | None = Field(default=None, description="CONTACT_ATTEMPT일 때 접촉 방법 코드")
    attempted_at: date | None = Field(default=None, description="CONTACT_ATTEMPT일 때 접촉 날짜")
    summary: str = Field(
        description="CHANGE = 프로그램 변경 기록 문장, RELATION_CONFIRMED = 거래 관계 변경 문장, "
        "CONTACT_ATTEMPT = 꼬리 질문 보기 이름(없으면 빈 글)"
    )


class ScoreChange(_ApiModel):
    """#942 되먹임 ①: 지금 평가와 바로 앞의 다른 평가의 차이. 저장하지 않고 읽을 때 계산."""

    changed_at: datetime = Field(description="점수가 지금 값이 된 평가의 시각")
    since_eval_id: str = Field(description="견준 앞 평가 ID")
    score_before: int
    score_after: int
    classification_before: str
    classification_after: str
    rule_version_changed: bool = Field(description="두 평가의 규칙 설정 버전이 다르면 true")
    items: list[ScoreChangeItem] = Field(default_factory=list)
    records: list[ScoreChangeRecord] = Field(default_factory=list)


class FinancialSource(_ApiModel):
    fiscal_year: int = Field(ge=1900, le=9999, strict=True)
    source_name: str = Field(min_length=1, max_length=80)
    source_url: str = Field(
        pattern=(
            r"^https://(dart\.fss\.or\.kr/dsaf001/main\.do\?rcpNo=[0-9]{14}"
            r"|www\.data\.go\.kr/data/15043459/openapi\.do)$"
        )
    )


class AnnualRevenue(FinancialSource):
    """공개 자료에서 확인한 법인의 연매출 한 건."""

    amount_krw: str = Field(pattern=r"^(0|[1-9][0-9]{0,23})$")


class FinancialAmount(FinancialSource):
    amount_krw: str = Field(pattern=r"^(0|-?[1-9][0-9]{0,23})$")
    statement_scope: Literal["OFS", "CFS"]


class FinancialMetrics(_ApiModel):
    operating_profit: FinancialAmount | None = None
    net_income: FinancialAmount | None = None
    total_assets: FinancialAmount | None = None
    total_liabilities: FinancialAmount | None = None


class OpportunityDetail(_ApiModel):
    """근거 상세 S2. 영역별 구성 함수(detail_sections)가 순서대로 조립한다 (BR10.5)."""

    header: DetailHeader
    review_items: list[ReviewItem] = Field(default_factory=list)
    stage: dict[str, Any] | None = None
    reasons: Reasons
    requirements: list[RequirementCheckView]
    approval_eligibility: ApprovalEligibility
    process_links: list[ProcessLinkView]
    evidence: list[EvidenceView]
    homepage_needs_confirm: bool = False
    scores: Scores | None = Field(default=None, description="평가가 아직 없으면 null")
    records: DetailRecords = Field(default_factory=DetailRecords)
    annual_revenue: AnnualRevenue | None = None
    financial_metrics: FinancialMetrics | None = None
    recontact: dict[str, Any] | None = None
    eval_id: str | None = None
    previous_eval_id: str | None = None
    reevaluated: bool = False
    score_change: ScoreChange | None = Field(
        default=None,
        description=(
            "#942 지난 평가와 달라진 것. 앞 평가가 없거나 점수·분류·항목이 모두 같으면 null"
        ),
    )
    map: DetailMap | None = Field(
        default=None,
        description="#803 작은 지도. 설정 좌표·저장된 공공좌표가 없거나 가상 사례면 null",
    )


# ---------------------------------------------------------------------------
# POST /opportunities/{oppId}/opinions (S3 의견)
# ---------------------------------------------------------------------------


class OpinionRequest(_RequestModel):
    """W7 의견 저장 요청. NOT_TARGET이면 reason 1~200자 필수(BR9.1). memo·reason에 연락처 금지."""

    opinion: Opinion
    eval_id: str = Field(min_length=1)
    expected_version: int | None = None
    reason: str | None = Field(default=None, max_length=200)
    memo: str | None = Field(default=None, max_length=200)


class OpinionResponse(OpinionRecord):
    """응답 data: RecordMeta + opinion·reason·memo. 이전 값은 meta.previousValue."""


# 화면·테스트가 참고할 수 있는 응답 유형 별칭
class NoteRequest(_RequestModel):
    # #742: ADVICE = 영업 코치 피드백 한 줄(#750부터 [이대로 저장] 때 모두 남김).
    # #750: CALL_PREP = 영업 코치가 준 다음 통화에 물어볼 것(줄바꿈으로 이은 한 행).
    # #771: HANDOFF = 전달 사항(받는 사람 toStaffKey 필수).
    kind: Literal["MEMO", "RESEARCH", "ADVICE", "CALL_PREP", "HANDOFF"] = "MEMO"
    text: str
    to_staff_key: str | None = Field(default=None, max_length=64)
    # #853: 사람 대신 역할 묶음(설정 handoffTeams의 key)으로 보낼 때. toStaffKey와 둘 중 하나만.
    to_team: str | None = Field(default=None, max_length=32)
    eval_id: str | None = None
    # #259: 검토사항 자료 줄 번호. 없으면 지금과 같은 일반 메모.
    item_id: str | None = None
    expected_version: int | None = Field(default=None, ge=0)
    memo: str | None = Field(default=None, max_length=200)


class NoteResponse(RecordMeta):
    note_id: str


class MainPhoneConfirmRequest(_RequestModel):
    expected_phone: str


class MainPhoneConfirmResponse(_ApiModel):
    main_phone: str
    main_phone_confirmed_at: datetime
    main_phone_confirmed_by: str


OutcomeStatus = Literal[
    "NOT_EXECUTED",
    "IN_PROGRESS",
    "SAMPLE_OR_REGISTRATION_APPROVED",
    "ON_HOLD",
    "WON",
    "LOST",
]


class OutcomeAnswerInput(_RequestModel):
    """#607 꼬리 질문 답 하나(코드만, 문구는 저장하지 않는다)."""

    question_id: str = Field(min_length=1, max_length=40)
    answer_id: str = Field(min_length=1, max_length=40)
    # #742: 누가 채웠나. 영업 코치가 채운 답을 그대로 저장하면 AI_CONFIRMED, 빠지면 STAFF.
    # AI_CHANGED: AI가 채운 답을 [고치기]에서 다른 보기로 바꿔 저장(PM 결정 2026-11-14).
    filled_by: Literal["STAFF", "AI_CONFIRMED", "AI_CHANGED"] | None = None


class OutcomeRequest(_RequestModel):
    """계약 C1의 코드 값. #211 공통 코드표와 같은 계약으로 연결한다."""

    status: OutcomeStatus
    reply_received: bool = False
    next_schedule_at: date | None = None
    next_schedule_note: str | None = None
    reason: str | None = None
    lost_reason_code: LostReasonCode | None = None
    action_id: str | None = None
    method: Literal["CALL", "EMAIL", "VISIT"] | None = None
    result: Literal["REACHED", "ABSENT", "DECLINED"] | None = None
    attempted_at: date | None = None
    judgment_check: JudgmentCheck | None = None
    eval_id: str | None = None
    expected_version: int | None = Field(default=None, ge=0)
    memo: str | None = Field(default=None, max_length=200)
    # #607: 꼬리 질문 답(코드)과 [단계 고치기]. 둘 다 선택이며 옛 요청은 그대로 받는다.
    answers: list[OutcomeAnswerInput] = Field(default_factory=list, max_length=20)
    step_override: SalesStep | None = None
    # #697: 제외한 회사에 접촉을 남기면서 검토 의견을 영업 대상으로 되돌릴지. 접촉 기록에서만.
    restore_excluded: bool = False


class OutcomeResponse(RecordMeta):
    status: OutcomeStatus


class BookmarkRequest(_RequestModel):
    """관심 켜고 끄기 요청(#356). 관심은 평가와 무관해 evalId를 받지 않는다."""

    active: bool
    expected_version: int | None = Field(default=None, ge=0)


class BookmarkResponse(BookmarkRecord):
    """응답 data: RecordMeta + active. 이전 값은 meta.previousValue."""


class RelationRequest(_RequestModel):
    relation_status: RelationStatus
    eval_id: str = Field(min_length=1, strict=True)


class RelationResponse(_ApiModel):
    relation_status: RelationStatus
    relation_confirmed_at: date
    relation_confirmed_by: str
    eval_id: str


class ActivityItem(_ApiModel):
    at: datetime
    actor: str
    kind: str
    summary: str
    previous_value: str | None = None
    eval_id: str | None = None
    # #253: 이 줄을 만든 저장 행(메모·영업 기록)과 잘못 입력 표시. 그 밖의 줄은 비워 둔다.
    record_id: str | None = None
    record_kind: Literal["NOTE", "OUTCOME"] | None = None
    cancelled: bool = False
    cancelled_by: str | None = None
    cancelled_at: datetime | None = None
    # #849: 화면이 흐름 줄·내용 카드·AI 피드백을 글 쪼개기 없이 나누려고 싣는 값.
    # 더하는 칸이고 DB는 그대로다.
    # 영업 기록 줄(recordKind OUTCOME)만 아래 아홉 칸을 채우고, 그 밖의 줄은 null이다.
    status: str | None = None
    method: str | None = None
    result: str | None = None
    attempted_at: date | None = None
    next_schedule_at: date | None = None
    next_schedule_note: str | None = None
    lost_reason_code: str | None = None
    first_mover: str | None = None
    memo: str | None = None
    # 메모 줄(recordKind NOTE)만 채운다. text는 앞머리 없는 저장 글이고 잘못 입력 행은 null.
    note_kind: str | None = None
    text: str | None = None
    # #980: summary·text의 전화·이메일을 가렸으면 true.
    # 가리지 않은 글은 POST /notes/{noteId}/reveal로만 준다.
    text_masked: bool = False


class RecordCancelRequest(_RequestModel):
    reason: str | None = Field(default=None, max_length=200)
    eval_id: str | None = None


class RecordCancelResponse(_ApiModel):
    record_id: str
    record_kind: Literal["NOTE", "OUTCOME"]
    cancelled_by: str
    cancelled_at: datetime


RecordCancelEnvelope = Envelope[RecordCancelResponse]
OutcomeEnvelope = Envelope[OutcomeResponse]


class SalesStepEntry(_ApiModel):
    code: SalesStep
    label: str
    stage: SalesOutcomeStatus


class SalesAnswerOption(_ApiModel):
    answer_id: str
    label: str
    reaches: SalesStep | None = None
    # #643: 마무리 답 칸. 질문 파일 그대로, 없으면 null.
    closes: Literal["WON", "LOST", "ON_HOLD"] | None = None
    lost_reason: LostReasonCode | None = None
    # #691: 화면이 미리 골라 두는 보기(질문 파일 그대로, 없으면 false).
    default: bool = False


class SalesShowWhen(_ApiModel):
    answers: dict[str, list[str]]


class SalesCoachRequiredWhen(_ApiModel):
    answers: dict[str, list[str]]


class SalesCoachView(_ApiModel):
    """#742 질문 파일의 coach 칸 그대로(영업 코치가 그 질문을 다루는 방식·필수 여부·확인사항 말)."""

    fill: Literal["AI", "SUGGEST", "STAFF"]
    required: bool
    required_when: SalesCoachRequiredWhen | None = None
    keyword: str | None = None


class SalesQuestionView(_ApiModel):
    question_id: str
    text: str
    step: SalesStep | Literal["ALL"]
    show_when: SalesShowWhen | None = None
    # #652: 보기를 회사 값에서 가져오는 질문(여러 개 고름). answers는 서버가 목록으로 채운다.
    choices: Literal["PROCESS", "INDUSTRY", "MATERIAL"] | None = None
    answers: list[SalesAnswerOption]
    # #742: 질문 파일에 coach 칸이 없으면 null.
    coach: SalesCoachView | None = None


class SalesQuestionsView(_ApiModel):
    """#607 GET /sales-questions. 질문 파일을 화면에 주는 모양."""

    version: int
    steps: list[SalesStepEntry]
    questions: list[SalesQuestionView]


SalesQuestionsEnvelope = Envelope[SalesQuestionsView]
BookmarkEnvelope = Envelope[BookmarkResponse]
RelationEnvelope = Envelope[RelationResponse]
QuestionReplyEnvelope = Envelope[QuestionReplyResponse]
ReviewCheckEnvelope = Envelope[ReviewCheckResponse]
MainPhoneConfirmEnvelope = Envelope[MainPhoneConfirmResponse]
ActivityEnvelope = Envelope[list[ActivityItem]]
NoteEnvelope = Envelope[NoteResponse]
ConfigUiEnvelope = Envelope[ConfigUi]
OpportunityListEnvelope = Envelope[list[OpportunityCard]]
OpportunityDetailEnvelope = Envelope[OpportunityDetail]
OpinionEnvelope = Envelope[OpinionResponse]
