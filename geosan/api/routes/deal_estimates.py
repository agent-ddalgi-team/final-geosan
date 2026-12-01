"""예상 거래 금액과 영업 실적 숫자(#1025, 계약 C1, PM 결정 2026-11-30).

- `GET·POST /opportunities/{oppId}/deal-estimates`, `DELETE …/deal-estimates/{estimateId}`:
  담당자가 기업 상세 [예상 거래]에 직접 적는 추정 금액(예상 연 매출·원가·단가).
- `GET /deal-numbers`: 새 영업기회 건수와 금액 합계·기대값(영업 분석 카드·영업 홈이 함께 쓴다).

지키는 것:
- 프로그램은 단가·견적 금액을 정해 주지 않는다(CON-23). 담당자가 적은 값에 빼기(이익)와 성사율
  곱하기(기대값)만 한다.
- 덧붙이기만 한다. 고칠 때도 새 행을 더하고 앞의 행은 지난 값으로 남긴다.
- 저장만 한다: AI·외부 호출 없음, 다시 평가하지 않음, 활동 이력(변경 기록)에 남기지 않음.
- 거산 내부 숫자다. 외부 AI·검색·엑셀·회사별 보고서·질문 목록·사례 파일·MCP 도구·로그로 내보내지
  않는다. 이 표(rec_deal_estimate)를 읽는 곳은 이 파일과 배포용 사본 만들기뿐이다.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Annotated

from fastapi import APIRouter, Path, Query
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from geosan.api.deps import SessionDep, StaffDep, runtime_for
from geosan.api.routes.records import latest_outcome, sales_step_state
from geosan.api.routes.sales_analysis import _period_day, _steps_after
from geosan.api.schemas import Envelope, Meta, _ApiModel, _RequestModel
from geosan.config.errors import FieldError, InputError, NotFoundError, RunFailedError
from geosan.config.sales_questions import KST, STEP_ORDER
from geosan.config.validators import contact_field_error, find_contact
from geosan.dashboard.deal_numbers import (
    Amount,
    WinRate,
    build_deal_numbers,
    current_step,
    is_in_progress,
    win_rates,
)
from geosan.dashboard.sales_analysis import CompanyRecords, load_company_records
from geosan.opportunity.models import Opportunity
from geosan.records.models import (
    DEAL_AMOUNT_MAX_MANWON,
    DEAL_BASIS_NOTE_MAX_LENGTH,
    DEAL_UNIT_PRICE_MAX_WON,
    DealEstimate,
)
from geosan.rules.codes import DealPriceUnit, SalesStep
from geosan.storage.base import new_id, utcnow

router = APIRouter()

# 새 영업기회로 세는 세부 단계(PM 결정 2026-11-30 "수요 확인에 처음 들어간 회사", 계약 C1
# `/deal-numbers` basis.opportunityStep). 연락만 닿은 회사는 세지 않는다.
OPPORTUNITY_STEP = SalesStep.DEMAND_CONFIRMED
_VIRTUAL_DATASET_KIND = "VIRTUAL_REVIEWED"


# ---------------------------------------------------------------------------
# 응답·요청 모양
# ---------------------------------------------------------------------------


class DealEstimateView(_ApiModel):
    """금액 한 줄. profitManwon·marginPercent는 원가를 적었을 때만 있다."""

    estimate_id: str
    revenue_manwon: int
    cost_manwon: int | None
    profit_manwon: int | None
    margin_percent: int | None
    unit_price_won: int | None
    unit_price_unit: DealPriceUnit | None
    basis_note: str | None
    staff_key: str
    staff_name: str | None
    created_at: datetime


class WinRateView(_ApiModel):
    won: int
    closed: int
    ratio: float | None


class DealStage(_ApiModel):
    status: str | None
    sales_step: SalesStep | None
    win_rate: WinRateView | None


class DealExpected(_ApiModel):
    revenue_manwon: int
    profit_manwon: int | None


class DealEstimatesData(_ApiModel):
    current: DealEstimateView | None
    history: list[DealEstimateView]
    stage: DealStage
    expected: DealExpected | None
    in_pipeline: bool


class DealEstimateRequest(_RequestModel):
    revenue_manwon: int = Field(strict=True)
    cost_manwon: int | None = Field(default=None, strict=True)
    unit_price_won: int | None = Field(default=None, strict=True)
    unit_price_unit: DealPriceUnit | None = None
    basis_note: str | None = None


class DealBasisView(_ApiModel):
    opportunity_step: SalesStep
    min_sample_for_ratio: int
    closed_window_days: int
    period_from: date | None
    period_to: date | None


class MonthCountView(_ApiModel):
    month: str
    count: int


class NewOpportunitiesView(_ApiModel):
    this_month: int
    last_month: int
    in_period: int | None
    previous_period: int | None
    monthly: list[MonthCountView]


class StepPipelineView(_ApiModel):
    step: SalesStep
    company_count: int
    filled_count: int
    revenue_manwon: int
    profit_manwon: int
    win_rate: WinRateView
    expected_revenue_manwon: int | None
    expected_profit_manwon: int | None


class CompanyRefView(_ApiModel):
    opp_id: str
    name: str


class PipelineView(_ApiModel):
    company_count: int
    filled_count: int
    revenue_manwon: int
    profit_manwon: int
    profit_filled_count: int
    expected_revenue_manwon: int
    expected_profit_manwon: int
    held_out_count: int
    held_out_revenue_manwon: int
    by_sales_step: list[StepPipelineView]
    missing: list[CompanyRefView]


class OnHoldView(_ApiModel):
    company_count: int
    filled_count: int
    revenue_manwon: int


class WonView(_ApiModel):
    company_count: int
    filled_count: int
    revenue_manwon: int
    profit_manwon: int


class OppAmountView(_ApiModel):
    opp_id: str
    revenue_manwon: int


class DealNumbersData(_ApiModel):
    as_of: datetime
    basis: DealBasisView
    new_opportunities: NewOpportunitiesView
    pipeline: PipelineView
    on_hold: OnHoldView
    won: WonView
    estimates: list[OppAmountView]


# ---------------------------------------------------------------------------
# 읽기 도우미
# ---------------------------------------------------------------------------


def _settings(session: Session):
    """영업 분석표와 같은 기준(표본 수·성사 기간)을 쓴다. 숫자를 지어내지 않는다(규칙 ⑩)."""
    settings = runtime_for(session).app_settings.sales_analysis
    if settings is None:
        raise RunFailedError(
            "영업 분석표 기준(salesAnalysis)이 설정에 없습니다. 앱 설정 파일을 확인해 주세요."
        )
    return settings


def _companies(session: Session, only: str | None = None) -> list[CompanyRecords]:
    """영업 분석표와 같은 대상·같은 계산으로 회사 기록을 읽는다(`/sales-analysis`와 숫자가 맞게).

    `only`를 주면(한 회사 읽기) 지금 세부 단계는 그 회사 것만 계산한다. 성사율에 쓰는 "어디까지
    갔나"(행마다의 단계)는 모든 회사에서 그대로 계산한다.
    """
    dataset_kind = runtime_for(session).app_settings.active_dataset_kind

    def step_of(opp_id: str, status: str):
        if only is not None and opp_id != only:
            return None
        return sales_step_state(session, opp_id, status=status).code

    return load_company_records(
        session,
        dataset_kind=dataset_kind.value,
        sales_step_of=step_of,
        confirmed_only=True,
        steps_after_of=lambda opp_id: _steps_after(session, opp_id),
    )


def _live_rows(session: Session, opp_id: str) -> list[DealEstimate]:
    """그 회사의 지우지 않은 줄. 최근 것부터(시각이 같으면 번호 = 시간순 ULID로 가린다)."""
    return list(
        session.scalars(
            select(DealEstimate)
            .where(DealEstimate.opp_id == opp_id, DealEstimate.deleted_at.is_(None))
            .order_by(DealEstimate.created_at.desc(), DealEstimate.estimate_id.desc())
        )
    )


def _current_amounts(session: Session, virtual: bool) -> dict[str, DealEstimate]:
    """금액이 적혀 있는 모든 회사의 지금 줄(지우지 않은 가장 최근 줄).

    영업 분석표가 회사를 고르는 기준(기회의 가상 여부)과 같은 기준으로 고른다. 금액 행에 적힌
    묶음 이름으로 고르면, 그 값이 비었거나 평가와 다른 회사의 금액이 합계에서 조용히 빠진다.
    """
    current: dict[str, DealEstimate] = {}
    for row in session.scalars(
        select(DealEstimate)
        .join(Opportunity, DealEstimate.opp_id == Opportunity.opp_id)
        .where(Opportunity.is_virtual.is_(virtual), DealEstimate.deleted_at.is_(None))
        .order_by(DealEstimate.created_at, DealEstimate.estimate_id)
    ):
        current[row.opp_id] = row
    return current


def _amount(row: DealEstimate) -> Amount:
    return Amount(revenue=row.revenue_manwon, cost=row.cost_manwon)


def _margin_percent(revenue: int, profit: int | None) -> int | None:
    """이익 ÷ 매출 × 100. 기대값(`WinRate.times`)과 같은 0.5 올림이다(−37.5 → −38)."""
    if profit is None or revenue <= 0:
        return None
    exact = Decimal(profit) * 100 / Decimal(revenue)
    return int(exact.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def _view(row: DealEstimate, names: dict[str, str]) -> DealEstimateView:
    amount = _amount(row)
    return DealEstimateView(
        estimate_id=row.estimate_id,
        revenue_manwon=row.revenue_manwon,
        cost_manwon=row.cost_manwon,
        profit_manwon=amount.profit,
        margin_percent=_margin_percent(row.revenue_manwon, amount.profit),
        unit_price_won=row.unit_price_won,
        unit_price_unit=row.unit_price_unit,
        basis_note=row.basis_note,
        staff_key=row.staff_key,
        staff_name=names.get(row.staff_key),
        created_at=row.created_at,
    )


def _rate_view(rate: WinRate) -> WinRateView:
    return WinRateView(won=rate.won, closed=rate.closed, ratio=rate.ratio)


@dataclass(frozen=True)
class _StageInfo:
    """그 회사의 지금 단계와 성사율. 금액 줄과 상관없어 쓰기 잠금을 잡기 전에 계산해 둔다."""

    stage: DealStage
    rate: WinRate | None
    in_pipeline: bool


def _stage_info(session: Session, opportunity: Opportunity) -> _StageInfo:
    """지금 단계의 성사율은 `/deal-numbers`와 같은 계산이다. 진행 중이 아니면 단계·성사율이 없다."""
    outcome = latest_outcome(session, opportunity.opp_id)
    if outcome is None:
        return _StageInfo(DealStage(status=None, sales_step=None, win_rate=None), None, False)
    settings = _settings(session)
    steps = [step.value for step in STEP_ORDER]
    companies = _companies(session, only=opportunity.opp_id)
    company = next((item for item in companies if item.opp_id == opportunity.opp_id), None)
    if company is None or not is_in_progress(company):
        return _StageInfo(
            DealStage(status=outcome.status, sales_step=None, win_rate=None), None, False
        )
    step = current_step(company, steps)
    rate = win_rates(
        companies,
        steps,
        now=utcnow(),
        closed_window_days=settings.closed_window_days,
        min_sample_for_ratio=settings.min_sample_for_ratio,
    )[step]
    return _StageInfo(
        DealStage(status=outcome.status, sales_step=SalesStep(step), win_rate=_rate_view(rate)),
        rate,
        True,
    )


def _estimates_data(
    session: Session, opportunity: Opportunity, info: _StageInfo
) -> DealEstimatesData:
    """그 회사의 금액 줄(지금 값·지난 값)에 미리 계산한 단계·성사율을 붙이고 기대값을 낸다."""
    names = {entry.key: entry.display_name for entry in runtime_for(session).app_settings.staff}
    rows = _live_rows(session, opportunity.opp_id)
    current = rows[0] if rows else None
    expected: DealExpected | None = None
    if current is not None and info.rate is not None:
        amount = _amount(current)
        revenue = info.rate.times(amount.revenue)
        if revenue is not None:
            expected = DealExpected(
                revenue_manwon=revenue,
                profit_manwon=info.rate.times(amount.profit) if amount.profit is not None else None,
            )
    return DealEstimatesData(
        current=_view(current, names) if current else None,
        history=[_view(row, names) for row in rows[1:]],
        stage=info.stage,
        expected=expected,
        in_pipeline=info.in_pipeline,
    )


def _opportunity(session: Session, opp_id: str) -> Opportunity:
    opportunity = session.get(Opportunity, opp_id)
    if opportunity is None:
        raise NotFoundError("예상 거래 금액을 볼 기회가 없습니다.")
    return opportunity


def _meta(opportunity: Opportunity, now: datetime) -> Meta:
    return Meta(
        updated_at=now,
        dataset_kind=opportunity.dataset_kind,
        has_virtual_data=opportunity.is_virtual,
    )


def _begin_write(session: Session) -> None:
    connection = session.connection()
    if not connection.connection.driver_connection.in_transaction:
        connection.exec_driver_sql("BEGIN IMMEDIATE")


def _checked(body: DealEstimateRequest) -> str | None:
    """요청 칸을 검사하고 저장할 기준 메모(앞뒤 빈칸을 지운 글, 빈 글은 None)를 돌려준다."""
    errors: list[FieldError] = []
    if not 1 <= body.revenue_manwon <= DEAL_AMOUNT_MAX_MANWON:
        errors.append(
            FieldError(
                path="revenueManwon",
                message=f"1 ~ {DEAL_AMOUNT_MAX_MANWON:,}만 원 사이로 적어 주세요.",
            )
        )
    if body.cost_manwon is not None and not 0 <= body.cost_manwon <= DEAL_AMOUNT_MAX_MANWON:
        errors.append(
            FieldError(
                path="costManwon",
                message=f"0 ~ {DEAL_AMOUNT_MAX_MANWON:,}만 원 사이로 적어 주세요.",
            )
        )
    if body.unit_price_won is not None and not 1 <= body.unit_price_won <= DEAL_UNIT_PRICE_MAX_WON:
        errors.append(
            FieldError(
                path="unitPriceWon",
                message=f"1 ~ {DEAL_UNIT_PRICE_MAX_WON:,}원 사이로 적어 주세요.",
            )
        )
    if body.unit_price_won is not None and body.unit_price_unit is None:
        errors.append(FieldError(path="unitPriceUnit", message="단가 단위를 선택해 주세요."))
    if body.unit_price_won is None and body.unit_price_unit is not None:
        errors.append(FieldError(path="unitPriceWon", message="단위만 있고 단가가 없습니다."))
    note = (body.basis_note or "").strip() or None
    if note is not None:
        if len(note) > DEAL_BASIS_NOTE_MAX_LENGTH:
            errors.append(
                FieldError(
                    path="basisNote",
                    message=f"{DEAL_BASIS_NOTE_MAX_LENGTH}자 이내로 적어 주세요.",
                )
            )
        kind = find_contact(note)
        if kind is not None:
            errors.append(contact_field_error("basisNote", kind))
    if errors:
        raise InputError("예상 거래 금액을 확인해 주세요.", fields=errors)
    return note


# ---------------------------------------------------------------------------
# 경로
# ---------------------------------------------------------------------------


@router.get("/opportunities/{oppId}/deal-estimates", response_model=Envelope[DealEstimatesData])
def read_deal_estimates(opp_id: Annotated[str, Path(alias="oppId")], session: SessionDep):
    """그 회사의 예상 거래 금액. 읽기 전용이라 보기 전용 계정도 본다."""
    opportunity = _opportunity(session, opp_id)
    return Envelope[DealEstimatesData](
        data=_estimates_data(session, opportunity, _stage_info(session, opportunity)),
        meta=_meta(opportunity, utcnow()),
    )


@router.post("/opportunities/{oppId}/deal-estimates", response_model=Envelope[DealEstimatesData])
def add_deal_estimate(
    opp_id: Annotated[str, Path(alias="oppId")],
    body: DealEstimateRequest,
    session: SessionDep,
    staff: StaffDep,
):
    """예상 거래 금액을 적거나 고친다. 고칠 때도 새 줄을 더한다(앞의 줄은 지난 값)."""
    note = _checked(body)
    opportunity = _opportunity(session, opp_id)
    # 단계·성사율 계산(읽기만, 회사 기록 전체를 읽는다)은 쓰기 잠금을 잡기 전에 끝낸다.
    # 잠금 안에서 하면 그동안 다른 기록 저장이 기다린다.
    info = _stage_info(session, opportunity)
    _begin_write(session)
    now = utcnow()
    session.add(
        DealEstimate(
            estimate_id=new_id("deal"),
            opp_id=opp_id,
            revenue_manwon=body.revenue_manwon,
            cost_manwon=body.cost_manwon,
            unit_price_won=body.unit_price_won,
            unit_price_unit=body.unit_price_unit.value if body.unit_price_unit else None,
            basis_note=note,
            staff_key=staff,
            created_at=now,
            created_by=staff,
            dataset_kind=opportunity.dataset_kind,
            is_virtual=opportunity.is_virtual,
        )
    )
    session.flush()
    return Envelope[DealEstimatesData](
        data=_estimates_data(session, opportunity, info), meta=_meta(opportunity, now)
    )


@router.delete(
    "/opportunities/{oppId}/deal-estimates/{estimateId}",
    response_model=Envelope[DealEstimatesData],
)
def delete_deal_estimate(
    opp_id: Annotated[str, Path(alias="oppId")],
    estimate_id: Annotated[str, Path(alias="estimateId")],
    session: SessionDep,
    staff: StaffDep,
):
    """잘못 적은 줄을 숨긴다. 행은 남기고 지운 시각·지운 사람을 채운다."""
    opportunity = _opportunity(session, opp_id)
    info = _stage_info(session, opportunity)
    _begin_write(session)
    row = session.get(DealEstimate, estimate_id)
    if row is None or row.opp_id != opp_id or row.deleted_at is not None:
        raise NotFoundError(
            "삭제할 금액 항목이 없습니다.", "화면을 새로고침한 뒤 다시 확인해 주세요."
        )
    now = utcnow()
    row.deleted_at = now
    row.deleted_by = staff
    session.flush()
    return Envelope[DealEstimatesData](
        data=_estimates_data(session, opportunity, info), meta=_meta(opportunity, now)
    )


@router.get("/deal-numbers", response_model=Envelope[DealNumbersData])
def deal_numbers(
    session: SessionDep,
    period_from: Annotated[str | None, Query(alias="from")] = None,
    period_to: Annotated[str | None, Query(alias="to")] = None,
):
    """새 영업기회 건수와 예상 거래 금액의 합계·기대값. 계산만 하고 저장하지 않는다."""
    day_from = _period_day(period_from, "from")
    day_to = _period_day(period_to, "to")
    if day_from is not None and day_to is not None and day_from > day_to:
        raise InputError(
            "기간의 시작일이 끝일보다 뒤입니다.",
            fields=[
                FieldError(path="from", message="끝일보다 앞이어야 합니다."),
                FieldError(path="to", message="시작일보다 뒤여야 합니다."),
            ],
        )
    period = None if day_from is None and day_to is None else (day_from, day_to)
    settings = _settings(session)
    dataset_kind = runtime_for(session).app_settings.active_dataset_kind
    now = utcnow()
    current = _current_amounts(session, dataset_kind.value == _VIRTUAL_DATASET_KIND)
    result = build_deal_numbers(
        _companies(session),
        {opp_id: _amount(row) for opp_id, row in current.items()},
        step_order=[step.value for step in STEP_ORDER],
        opportunity_step=OPPORTUNITY_STEP.value,
        min_sample_for_ratio=settings.min_sample_for_ratio,
        closed_window_days=settings.closed_window_days,
        now=now,
        tz=KST,
        period=period,
    )
    data = DealNumbersData(
        as_of=result.as_of,
        basis=DealBasisView.model_validate(result.basis, from_attributes=True),
        new_opportunities=NewOpportunitiesView.model_validate(
            result.new_opportunities, from_attributes=True
        ),
        pipeline=PipelineView.model_validate(result.pipeline, from_attributes=True),
        on_hold=OnHoldView.model_validate(result.on_hold, from_attributes=True),
        won=WonView.model_validate(result.won, from_attributes=True),
        estimates=[
            OppAmountView(opp_id=opp_id, revenue_manwon=row.revenue_manwon)
            for opp_id, row in sorted(current.items())
        ],
    )
    return Envelope[DealNumbersData](
        data=data,
        meta=Meta(
            updated_at=now,
            dataset_kind=dataset_kind,
            has_virtual_data=dataset_kind.value == _VIRTUAL_DATASET_KIND,
        ),
    )
