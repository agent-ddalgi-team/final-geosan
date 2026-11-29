"""영업 실적 숫자(#1025, 계약 C1 `/deal-numbers`, PM 결정 2026-11-30).

새 영업기회 건수, 담당자가 적은 예상 거래 금액의 합계, 단계별 성사율, 기대 매출·기대 이익을
계산한다. 순수 계산이다: DB·시각·설정을 직접 읽지 않고 창구가 넘긴 값만 쓴다(NFR12).

프로그램은 단가·견적 금액을 정해 주지 않는다(CON-23). 여기서 하는 셈은 세 가지뿐이다.
- 빼기: 예상 이익 = 예상 매출 − 예상 원가(원가를 적은 회사만)
- 세기: 성사율 = 지난 기록에서 그 단계까지 갔던 회사 가운데 성사한 비율
- 곱하기: 기대 매출·기대 이익 = 예상 매출·예상 이익 × 성사율

금액 단위는 모두 만 원이다. 점수·분류·순위에는 쓰지 않는다.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta, tzinfo
from decimal import ROUND_HALF_UP, Decimal

from geosan.dashboard.sales_analysis import (
    IN_PROGRESS_STATUSES,
    STATUS_LOST,
    STATUS_ON_HOLD,
    STATUS_WON,
    CompanyRecords,
    RecordLine,
    _closed_since,
    _contact_day,
    _ratio,
    furthest_step,
)

NEW_OPPORTUNITY_MONTHS = 6
"""달마다 새 영업기회 그림에 보이는 달 수(이번 달 포함). 규칙 숫자가 아니라 그림 폭이다."""


@dataclass(frozen=True)
class Amount:
    """한 회사의 지금 예상 거래 금액(지우지 않은 가장 최근 줄). 만 원."""

    revenue: int
    cost: int | None = None

    @property
    def profit(self) -> int | None:
        return None if self.cost is None else self.revenue - self.cost


@dataclass(frozen=True)
class WinRate:
    """그 세부 단계까지 갔고 결과가 난 회사 수(closed)와 그 가운데 성사(won).

    ratio는 표본(closed)이 기준보다 적으면 None이다(판단 보류).
    """

    won: int
    closed: int
    ratio: float | None

    def times(self, amount: int) -> int | None:
        """amount × (won ÷ closed), 만 원 0.5 올림. 판단 보류면 None."""
        if self.ratio is None or self.closed == 0:
            return None
        exact = Decimal(amount) * Decimal(self.won) / Decimal(self.closed)
        return int(exact.quantize(Decimal("1"), rounding=ROUND_HALF_UP))


@dataclass(frozen=True)
class MonthCount:
    month: str
    count: int


@dataclass(frozen=True)
class NewOpportunities:
    this_month: int
    last_month: int
    in_period: int | None
    previous_period: int | None
    monthly: list[MonthCount]


@dataclass(frozen=True)
class StepPipeline:
    step: str
    company_count: int
    filled_count: int
    revenue_manwon: int
    profit_manwon: int
    win_rate: WinRate
    expected_revenue_manwon: int | None
    expected_profit_manwon: int | None


@dataclass(frozen=True)
class CompanyRef:
    opp_id: str
    name: str


@dataclass(frozen=True)
class Pipeline:
    company_count: int
    filled_count: int
    revenue_manwon: int
    profit_manwon: int
    profit_filled_count: int
    expected_revenue_manwon: int
    expected_profit_manwon: int
    held_out_count: int
    held_out_revenue_manwon: int
    by_sales_step: list[StepPipeline]
    missing: list[CompanyRef]


@dataclass(frozen=True)
class OnHold:
    company_count: int
    filled_count: int
    revenue_manwon: int


@dataclass(frozen=True)
class Won:
    company_count: int
    filled_count: int
    revenue_manwon: int
    profit_manwon: int


@dataclass(frozen=True)
class DealBasis:
    opportunity_step: str
    min_sample_for_ratio: int
    closed_window_days: int
    period_from: date | None
    period_to: date | None


@dataclass(frozen=True)
class DealNumbers:
    as_of: datetime
    basis: DealBasis
    new_opportunities: NewOpportunities
    pipeline: Pipeline
    on_hold: OnHold
    won: Won


def _status(company: CompanyRecords) -> str:
    return company.lines[-1].status


def is_in_progress(company: CompanyRecords) -> bool:
    """진행 중 = 마지막 큰 단계가 성사·거절·보류가 아닌 회사."""
    return _status(company) in IN_PROGRESS_STATUSES


def current_step(company: CompanyRecords, step_order: Sequence[str]) -> str:
    """진행 중 회사의 지금 세부 단계. 답이 아직 없어 단계가 비면 코드표의 첫 단계로 본다."""
    return str(company.sales_step) if company.sales_step is not None else step_order[0]


def _closed_in_window(
    company: CompanyRecords, *, now: datetime, closed_window_days: int
) -> str | None:
    """결과(성사·거절)가 기간 안에 난 회사면 그 큰 단계, 아니면 None."""
    status = _status(company)
    if status not in (STATUS_WON, STATUS_LOST):
        return None
    since = _closed_since(company.lines)
    if since is None or since < now - timedelta(days=closed_window_days):
        return None
    return status


def win_rates(
    companies: Sequence[CompanyRecords],
    step_order: Sequence[str],
    *,
    now: datetime,
    closed_window_days: int,
    min_sample_for_ratio: int,
) -> dict[str, WinRate]:
    """세부 단계마다의 성사율.

    결과(성사·거절)가 closed_window_days 안에 난 회사 가운데, 기록으로 이른 가장 먼 세부 단계가
    그 단계 이상인 회사를 closed로, 그 가운데 성사를 won으로 센다. 건너뛴 단계는 지나온 것으로
    본다(자료·견적까지 간 회사는 수요 확인도 지난 회사다). 표본이 기준보다 적으면 ratio는 None.
    """
    rank = {step: index for index, step in enumerate(step_order)}
    won = dict.fromkeys(step_order, 0)
    closed = dict.fromkeys(step_order, 0)
    for company in companies:
        status = _closed_in_window(company, now=now, closed_window_days=closed_window_days)
        if status is None:
            continue
        furthest = furthest_step(company.lines, step_order)
        if furthest is None:
            continue
        for step in step_order:
            if rank[step] <= rank[furthest]:
                closed[step] += 1
                if status == STATUS_WON:
                    won[step] += 1
    return {
        step: WinRate(
            won=won[step],
            closed=closed[step],
            ratio=(
                _ratio(won[step], closed[step]) if closed[step] >= min_sample_for_ratio else None
            ),
        )
        for step in step_order
    }


def opportunity_day(
    lines: Sequence[RecordLine], step_order: Sequence[str], opportunity_step: str, tz: tzinfo
) -> date | None:
    """새 영업기회가 된 날: 저장한 뒤의 세부 단계가 처음으로 opportunity_step 이상이 된 행의 날짜.

    날짜는 그 행의 접촉 날짜(없으면 저장한 날). 그런 행이 없으면 None이다.
    """
    rank = {step: index for index, step in enumerate(step_order)}
    floor = rank[opportunity_step]
    for line in lines:
        if line.step_after in rank and rank[line.step_after] >= floor:
            return _contact_day(line, tz)
    return None


def _month_keys(today: date, months: int) -> list[str]:
    keys: list[str] = []
    year, month = today.year, today.month
    for _ in range(months):
        keys.append(f"{year:04d}-{month:02d}")
        year, month = (year, month - 1) if month > 1 else (year - 1, 12)
    keys.reverse()
    return keys


def new_opportunities(
    companies: Sequence[CompanyRecords],
    step_order: Sequence[str],
    opportunity_step: str,
    *,
    today: date,
    tz: tzinfo,
    period: tuple[date | None, date | None] | None,
    months: int = NEW_OPPORTUNITY_MONTHS,
) -> NewOpportunities:
    """달마다·기간 안의 새 영업기회 건수. 한 회사는 한 번만 센다(끝난 회사도 그 달에 센다)."""
    days = [
        day
        for company in companies
        if (day := opportunity_day(company.lines, step_order, opportunity_step, tz)) is not None
    ]
    keys = _month_keys(today, max(months, 2))
    by_month = dict.fromkeys(keys, 0)
    for day in days:
        key = f"{day:%Y-%m}"
        if key in by_month:
            by_month[key] += 1
    in_period: int | None = None
    previous: int | None = None
    if period is not None:
        day_from, day_to = period[0], period[1] or today
        in_period = sum(
            1 for day in days if (day_from is None or day >= day_from) and day <= day_to
        )
        if period[0] is not None and period[1] is not None:
            length = (day_to - day_from).days + 1
            before_to = day_from - timedelta(days=1)
            before_from = day_from - timedelta(days=length)
            previous = sum(1 for day in days if before_from <= day <= before_to)
    shown = keys[-months:]
    return NewOpportunities(
        this_month=by_month[keys[-1]],
        last_month=by_month[keys[-2]],
        in_period=in_period,
        previous_period=previous,
        monthly=[MonthCount(month=key, count=by_month[key]) for key in shown],
    )


def build_deal_numbers(
    companies: Sequence[CompanyRecords],
    amounts: Mapping[str, Amount],
    *,
    step_order: Sequence[str],
    opportunity_step: str,
    min_sample_for_ratio: int,
    closed_window_days: int,
    now: datetime,
    tz: tzinfo,
    period: tuple[date | None, date | None] | None = None,
) -> DealNumbers:
    """영업 실적 숫자를 계산한다. `companies`는 영업 분석표와 같은 대상(접촉 시도가 있는 회사)이다.

    `amounts`는 {기회 번호: 지금 예상 거래 금액}. 금액 합계와 성사율은 기간과 상관없이 지금
    기준이고, `period`는 새 영업기회의 기간 건수에만 쓴다.
    """
    if opportunity_step not in step_order:
        raise ValueError(
            f"새 영업기회로 세는 단계가 세부 단계 코드표에 없습니다: {opportunity_step!r}"
        )
    today = now.astimezone(tz).date()
    rates = win_rates(
        companies,
        step_order,
        now=now,
        closed_window_days=closed_window_days,
        min_sample_for_ratio=min_sample_for_ratio,
    )

    in_progress = [company for company in companies if is_in_progress(company)]
    rows: list[StepPipeline] = []
    held_out_count = 0
    held_out_revenue = 0
    for step in step_order:
        members = [company for company in in_progress if current_step(company, step_order) == step]
        if not members:
            continue
        filled = [amounts[company.opp_id] for company in members if company.opp_id in amounts]
        revenue = sum(amount.revenue for amount in filled)
        profit = sum(amount.profit for amount in filled if amount.profit is not None)
        rate = rates[step]
        expected_revenue = rate.times(revenue)
        if expected_revenue is None:
            held_out_count += len(filled)
            held_out_revenue += revenue
        rows.append(
            StepPipeline(
                step=step,
                company_count=len(members),
                filled_count=len(filled),
                revenue_manwon=revenue,
                profit_manwon=profit,
                win_rate=rate,
                expected_revenue_manwon=expected_revenue,
                expected_profit_manwon=rate.times(profit),
            )
        )
    filled_all = [amounts[company.opp_id] for company in in_progress if company.opp_id in amounts]
    missing = sorted(
        (company for company in in_progress if company.opp_id not in amounts),
        key=lambda company: company.name,
    )
    missing.sort(key=lambda company: _contact_day(company.lines[-1], tz), reverse=True)

    held = [company for company in companies if _status(company) == STATUS_ON_HOLD]
    held_amounts = [amounts[company.opp_id] for company in held if company.opp_id in amounts]
    won = [
        company
        for company in companies
        if _closed_in_window(company, now=now, closed_window_days=closed_window_days) == STATUS_WON
    ]
    won_amounts = [amounts[company.opp_id] for company in won if company.opp_id in amounts]

    return DealNumbers(
        as_of=now,
        basis=DealBasis(
            opportunity_step=opportunity_step,
            min_sample_for_ratio=min_sample_for_ratio,
            closed_window_days=closed_window_days,
            period_from=period[0] if period is not None else None,
            period_to=(period[1] or today) if period is not None else None,
        ),
        new_opportunities=new_opportunities(
            companies, step_order, opportunity_step, today=today, tz=tz, period=period
        ),
        pipeline=Pipeline(
            company_count=len(in_progress),
            filled_count=len(filled_all),
            revenue_manwon=sum(amount.revenue for amount in filled_all),
            profit_manwon=sum(amount.profit for amount in filled_all if amount.profit is not None),
            profit_filled_count=sum(1 for amount in filled_all if amount.profit is not None),
            # 표의 줄을 더하면 합계가 되도록, 단계마다 0.5 올림한 값을 더한다.
            expected_revenue_manwon=sum(row.expected_revenue_manwon or 0 for row in rows),
            expected_profit_manwon=sum(row.expected_profit_manwon or 0 for row in rows),
            held_out_count=held_out_count,
            held_out_revenue_manwon=held_out_revenue,
            by_sales_step=rows,
            missing=[CompanyRef(opp_id=company.opp_id, name=company.name) for company in missing],
        ),
        on_hold=OnHold(
            company_count=len(held),
            filled_count=len(held_amounts),
            revenue_manwon=sum(amount.revenue for amount in held_amounts),
        ),
        won=Won(
            company_count=len(won),
            filled_count=len(won_amounts),
            revenue_manwon=sum(amount.revenue for amount in won_amounts),
            profit_manwon=sum(amount.profit for amount in won_amounts if amount.profit is not None),
        ),
    )
