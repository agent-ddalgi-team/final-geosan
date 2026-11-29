"""#1025 영업 실적 숫자의 순수 계산(geosan/dashboard/deal_numbers.py). PM 결정 2026-11-30.

DB·시각·설정 없이 값만 넣어 본다. 회사 이름·금액은 모두 가상이다. 금액 단위는 만 원.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest

from geosan.dashboard.deal_numbers import (
    Amount,
    WinRate,
    build_deal_numbers,
    new_opportunities,
    opportunity_day,
    win_rates,
)
from geosan.dashboard.sales_analysis import CompanyRecords, RecordLine

KST = ZoneInfo("Asia/Seoul")
NOW = datetime(2026, 11, 30, 3, 0, tzinfo=UTC)  # 한국 시각 11/30 12:00
STEPS = ["NOT_REACHED", "REACHED", "DEMAND_CONFIRMED", "MATERIAL_QUOTE", "VISIT_SAMPLE"]
OPPORTUNITY = "DEMAND_CONFIRMED"


def line(day: str, step: str | None, status: str = "IN_PROGRESS", saved: datetime | None = None):
    return RecordLine(
        status=status,
        method="CALL",
        result="REACHED",
        attempted_at=date.fromisoformat(day),
        created_at=saved or datetime.fromisoformat(day).replace(tzinfo=UTC),
        lost_reason_code=None,
        step_after=step,
    )


def company(opp_id: str, lines, sales_step: str | None = None, name: str | None = None):
    return CompanyRecords(
        opp_id=opp_id,
        name=name or f"{opp_id}(가상)",
        process_codes=(),
        industries=(),
        sales_step=sales_step,
        lines=tuple(lines),
    )


def closed(opp_id: str, furthest: str, status: str, day: str = "2026-10-01"):
    """그 단계까지 갔다가 성사·거절로 끝난 회사."""
    return company(opp_id, [line(day, furthest), line(day, None, status=status)])


def rates(companies, min_sample: int = 1, window: int = 365):
    return win_rates(
        companies, STEPS, now=NOW, closed_window_days=window, min_sample_for_ratio=min_sample
    )


def numbers(companies, amounts, *, min_sample: int = 1, period=None):
    return build_deal_numbers(
        companies,
        amounts,
        step_order=STEPS,
        opportunity_step=OPPORTUNITY,
        min_sample_for_ratio=min_sample,
        closed_window_days=365,
        now=NOW,
        tz=KST,
        period=period,
    )


# ---------------------------------------------------------------------------
# 금액·성사율
# ---------------------------------------------------------------------------


def test_profit_is_revenue_minus_cost_and_missing_without_cost():
    """Given 매출 8,000·원가 6,400 / Then 이익 1,600. 원가를 안 적으면 이익은 계산하지 않는다."""
    assert Amount(revenue=8000, cost=6400).profit == 1600
    assert Amount(revenue=8000).profit is None
    assert Amount(revenue=5000, cost=6000).profit == -1000  # 손해 추정도 그대로 둔다


def test_expected_amount_rounds_half_up_and_is_none_when_held():
    """Given 성사율 1/3 / When 100만 원에 곱함 / Then 33(0.5 올림). 판단 보류면 값을 내지 않는다."""
    assert WinRate(won=1, closed=3, ratio=0.33).times(100) == 33
    assert WinRate(won=1, closed=2, ratio=0.5).times(5) == 3  # 2.5 → 3
    assert WinRate(won=2, closed=3, ratio=0.67).times(-100) == -67
    assert WinRate(won=1, closed=3, ratio=None).times(100) is None
    assert WinRate(won=0, closed=0, ratio=None).times(100) is None


def test_win_rate_counts_companies_that_reached_the_step_or_went_further():
    """Given 자료·견적까지 가서 성사 1곳, 수요 확인에서 거절 1곳
    / Then 수요 확인은 2곳 중 1곳, 자료·견적은 1곳 중 1곳, 방문·샘플은 0곳이다."""
    result = rates([closed("a", "MATERIAL_QUOTE", "WON"), closed("b", "DEMAND_CONFIRMED", "LOST")])
    assert (result["REACHED"].won, result["REACHED"].closed) == (1, 2)
    assert (result["DEMAND_CONFIRMED"].won, result["DEMAND_CONFIRMED"].closed) == (1, 2)
    assert result["DEMAND_CONFIRMED"].ratio == 0.5
    assert (result["MATERIAL_QUOTE"].won, result["MATERIAL_QUOTE"].closed) == (1, 1)
    assert (result["VISIT_SAMPLE"].won, result["VISIT_SAMPLE"].closed) == (0, 0)
    assert result["VISIT_SAMPLE"].ratio is None


def test_win_rate_is_held_when_the_sample_is_small():
    """Given 결과가 난 회사 2곳, 표본 기준 3 / Then 건수는 주고 비율은 주지 않는다(판단 보류)."""
    result = rates([closed("a", "REACHED", "WON"), closed("b", "REACHED", "LOST")], min_sample=3)
    assert (result["REACHED"].won, result["REACHED"].closed, result["REACHED"].ratio) == (
        1,
        2,
        None,
    )


def test_win_rate_ignores_open_held_and_old_results():
    """Given 진행 중·보류 회사와 기간(365일) 밖에 끝난 회사 / Then 성사율에 세지 않는다."""
    old = datetime(2025, 10, 1, tzinfo=UTC)
    companies = [
        company("open", [line("2026-11-01", "REACHED")], sales_step="REACHED"),
        company("held", [line("2026-11-01", "REACHED"), line("2026-11-02", None, "ON_HOLD")]),
        company(
            "old",
            [line("2025-09-30", "REACHED", saved=old), line("2025-10-01", None, "WON", saved=old)],
        ),
        closed("recent", "REACHED", "WON"),
    ]
    assert (rates(companies)["REACHED"].won, rates(companies)["REACHED"].closed) == (1, 1)


# ---------------------------------------------------------------------------
# 새 영업기회
# ---------------------------------------------------------------------------


def test_opportunity_day_is_the_first_contact_that_reached_demand_confirmed():
    """Given 연결(10/5) → 수요 확인(10/20) → 자료·견적(11/3) / Then 새 영업기회가 된 날은 10/20."""
    lines = [
        line("2026-10-05", "REACHED"),
        line("2026-10-20", "DEMAND_CONFIRMED"),
        line("2026-11-03", "MATERIAL_QUOTE"),
    ]
    assert opportunity_day(lines, STEPS, OPPORTUNITY, KST) == date(2026, 10, 20)


def test_opportunity_day_counts_a_jump_past_the_step_and_ignores_contact_only():
    """Given 연결에서 바로 자료·견적으로 건너뜀 / Then 그 날이 새 영업기회다.
    연락만 닿은 회사·단계가 없는 회사는 영업기회로 세지 않는다."""
    jumped = [line("2026-10-05", "REACHED"), line("2026-10-09", "MATERIAL_QUOTE")]
    assert opportunity_day(jumped, STEPS, OPPORTUNITY, KST) == date(2026, 10, 9)
    assert opportunity_day([line("2026-10-05", "REACHED")], STEPS, OPPORTUNITY, KST) is None
    assert opportunity_day([line("2026-10-05", None)], STEPS, OPPORTUNITY, KST) is None


def test_new_opportunities_by_month_and_period():
    """Given 9월 1곳·10월 2곳·11월 1곳 / Then 이번 달 1·지난달 2, 최근 6달이 오래된 달부터.
    기간 10/1~10/31은 2건이고 바로 앞 같은 길이 기간(8/31~9/30)은 1건이다."""
    companies = [
        company("a", [line("2026-09-10", "DEMAND_CONFIRMED")]),
        company("b", [line("2026-10-02", "DEMAND_CONFIRMED")]),
        # 끝난 회사도 영업기회가 된 달에 센다.
        company("c", [line("2026-10-28", "VISIT_SAMPLE"), line("2026-11-05", None, "LOST")]),
        company("d", [line("2026-11-12", "DEMAND_CONFIRMED")]),
        company("e", [line("2026-11-13", "REACHED")]),
    ]
    result = new_opportunities(
        companies,
        STEPS,
        OPPORTUNITY,
        today=date(2026, 11, 30),
        tz=KST,
        period=(date(2026, 10, 1), date(2026, 10, 31)),
    )
    assert (result.this_month, result.last_month) == (1, 2)
    assert [(row.month, row.count) for row in result.monthly] == [
        ("2026-06", 0),
        ("2026-07", 0),
        ("2026-08", 0),
        ("2026-09", 1),
        ("2026-10", 2),
        ("2026-11", 1),
    ]
    assert (result.in_period, result.previous_period) == (2, 1)


def test_new_opportunities_without_a_period_or_with_one_open_end():
    """Given 기간 없음 / Then 기간 건수는 없다. 한쪽만 주면 앞 기간은 견줄 수 없어 없다."""
    companies = [company("a", [line("2026-10-02", "DEMAND_CONFIRMED")])]
    today = date(2026, 11, 30)
    none = new_opportunities(companies, STEPS, OPPORTUNITY, today=today, tz=KST, period=None)
    assert (none.in_period, none.previous_period) == (None, None)
    open_end = new_opportunities(
        companies, STEPS, OPPORTUNITY, today=today, tz=KST, period=(date(2026, 10, 1), None)
    )
    assert (open_end.in_period, open_end.previous_period) == (1, None)
    open_start = new_opportunities(
        companies, STEPS, OPPORTUNITY, today=today, tz=KST, period=(None, date(2026, 9, 30))
    )
    assert (open_start.in_period, open_start.previous_period) == (0, None)


def test_january_looks_back_to_december():
    """Given 오늘이 1월 / Then 지난달은 지난해 12월이다."""
    result = new_opportunities(
        [company("a", [line("2026-12-20", "DEMAND_CONFIRMED")])],
        STEPS,
        OPPORTUNITY,
        today=date(2027, 1, 5),
        tz=KST,
        period=None,
    )
    assert (result.this_month, result.last_month) == (0, 1)
    assert result.monthly[-2].month == "2026-12"


# ---------------------------------------------------------------------------
# 합계·기대값
# ---------------------------------------------------------------------------


def _history():
    """자료·견적까지 갔던 회사 2곳 가운데 1곳 성사(50%), 수요 확인 이상은 4곳 가운데 1곳(25%)."""
    return [
        closed("w1", "MATERIAL_QUOTE", "WON"),
        closed("l1", "MATERIAL_QUOTE", "LOST"),
        closed("l2", "DEMAND_CONFIRMED", "LOST"),
        closed("l3", "DEMAND_CONFIRMED", "LOST"),
    ]


def test_pipeline_sums_amounts_by_step_and_multiplies_by_the_win_rate():
    """Given 수요 확인 2곳(1곳만 금액)·자료·견적 1곳 / Then 단계별 합계와 기대값이 나오고
    표의 줄을 더하면 합계가 된다. 원가를 안 적은 회사는 이익에서 빠진다."""
    companies = [
        *_history(),
        company("p1", [line("2026-11-10", "DEMAND_CONFIRMED")], "DEMAND_CONFIRMED"),
        company("p2", [line("2026-11-20", "DEMAND_CONFIRMED")], "DEMAND_CONFIRMED", "나중(가상)"),
        company("p3", [line("2026-11-15", "MATERIAL_QUOTE")], "MATERIAL_QUOTE"),
    ]
    amounts = {
        "p1": Amount(revenue=5000, cost=4000),
        "p3": Amount(revenue=8001),
        "w1": Amount(revenue=3000, cost=2500),
    }
    result = numbers(companies, amounts)
    demand, quote = result.pipeline.by_sales_step
    assert (demand.step, demand.company_count, demand.filled_count) == ("DEMAND_CONFIRMED", 2, 1)
    assert (demand.revenue_manwon, demand.profit_manwon) == (5000, 1000)
    assert (demand.win_rate.won, demand.win_rate.closed, demand.win_rate.ratio) == (1, 4, 0.25)
    assert (demand.expected_revenue_manwon, demand.expected_profit_manwon) == (1250, 250)
    assert (quote.step, quote.company_count, quote.filled_count) == ("MATERIAL_QUOTE", 1, 1)
    assert (quote.revenue_manwon, quote.profit_manwon) == (8001, 0)
    # 8,001 × 1/2 = 4,000.5 → 4,001 (0.5 올림)
    assert (quote.expected_revenue_manwon, quote.expected_profit_manwon) == (4001, 0)
    pipeline = result.pipeline
    assert (pipeline.company_count, pipeline.filled_count) == (3, 2)
    assert (pipeline.revenue_manwon, pipeline.profit_manwon, pipeline.profit_filled_count) == (
        13001,
        1000,
        1,
    )
    assert pipeline.expected_revenue_manwon == 1250 + 4001
    assert pipeline.expected_profit_manwon == 250
    assert (pipeline.held_out_count, pipeline.held_out_revenue_manwon) == (0, 0)
    assert [(ref.opp_id, ref.name) for ref in pipeline.missing] == [("p2", "나중(가상)")]
    # 성사한 곳에 적혀 있던 금액은 따로 보인다(합계·기대값에는 넣지 않는다).
    assert (result.won.company_count, result.won.filled_count) == (1, 1)
    assert (result.won.revenue_manwon, result.won.profit_manwon) == (3000, 500)


def test_steps_with_a_small_sample_are_left_out_of_the_expected_total():
    """Given 표본 기준 3, 자료·견적은 결과가 난 회사가 2곳뿐 / Then 그 단계는 기대값을 내지 않고
    "기대값에 넣지 못한 금액"으로 따로 센다. 수요 확인(4곳)은 기대값을 낸다."""
    companies = [
        *_history(),
        company("p1", [line("2026-11-10", "DEMAND_CONFIRMED")], "DEMAND_CONFIRMED"),
        company("p3", [line("2026-11-15", "MATERIAL_QUOTE")], "MATERIAL_QUOTE"),
    ]
    amounts = {"p1": Amount(revenue=4000, cost=3000), "p3": Amount(revenue=9000, cost=7000)}
    result = numbers(companies, amounts, min_sample=3)
    demand, quote = result.pipeline.by_sales_step
    assert (demand.expected_revenue_manwon, demand.expected_profit_manwon) == (1000, 250)
    assert quote.win_rate.ratio is None
    assert (quote.expected_revenue_manwon, quote.expected_profit_manwon) == (None, None)
    pipeline = result.pipeline
    assert (pipeline.revenue_manwon, pipeline.profit_manwon) == (13000, 3000)
    assert (pipeline.expected_revenue_manwon, pipeline.expected_profit_manwon) == (1000, 250)
    assert (pipeline.held_out_count, pipeline.held_out_revenue_manwon) == (1, 9000)


def test_held_and_closed_companies_are_not_in_the_pipeline():
    """Given 보류 1곳·거절 1곳에 금액이 적혀 있음 / Then 진행 중 합계에는 없고 보류는 따로 센다."""
    companies = [
        company("h", [line("2026-11-01", "REACHED"), line("2026-11-02", None, "ON_HOLD")]),
        closed("l", "REACHED", "LOST"),
        company("p", [line("2026-11-10", None)], None),
    ]
    amounts = {"h": Amount(revenue=700), "l": Amount(revenue=900), "p": Amount(revenue=100)}
    result = numbers(companies, amounts)
    assert (result.pipeline.company_count, result.pipeline.revenue_manwon) == (1, 100)
    # 답이 아직 없어 세부 단계가 빈 진행 중 회사는 코드표의 첫 단계(연결 전) 줄에 든다.
    assert [row.step for row in result.pipeline.by_sales_step] == ["NOT_REACHED"]
    assert (result.on_hold.company_count, result.on_hold.filled_count) == (1, 1)
    assert result.on_hold.revenue_manwon == 700
    assert (result.won.company_count, result.won.revenue_manwon) == (0, 0)


def test_missing_companies_are_listed_latest_contact_first():
    """Given 금액을 안 적은 진행 중 회사 3곳 / Then 최근 접촉 순, 같은 날이면 이름 순."""
    companies = [
        company("a", [line("2026-11-01", "REACHED")], "REACHED", "가(가상)"),
        company("b", [line("2026-11-20", "REACHED")], "REACHED", "다(가상)"),
        company("c", [line("2026-11-20", "REACHED")], "REACHED", "나(가상)"),
    ]
    result = numbers(companies, {})
    assert [ref.name for ref in result.pipeline.missing] == ["나(가상)", "다(가상)", "가(가상)"]
    assert (result.pipeline.filled_count, result.pipeline.revenue_manwon) == (0, 0)


def test_empty_records_give_zeroes_and_the_basis():
    """Given 기록이 없음 / Then 모든 숫자가 0이고 기준 칸은 넘긴 값 그대로다."""
    result = numbers([], {}, min_sample=10, period=(date(2026, 11, 1), None))
    assert result.pipeline.by_sales_step == []
    assert (result.pipeline.company_count, result.new_opportunities.this_month) == (0, 0)
    assert len(result.new_opportunities.monthly) == 6
    basis = result.basis
    assert (basis.opportunity_step, basis.min_sample_for_ratio, basis.closed_window_days) == (
        "DEMAND_CONFIRMED",
        10,
        365,
    )
    # 끝일을 비우면 오늘(한국 날짜)까지로 본다.
    assert (basis.period_from, basis.period_to) == (date(2026, 11, 1), date(2026, 11, 30))


def test_unknown_opportunity_step_is_an_error_not_a_silent_zero():
    """Given 코드표에 없는 단계를 영업기회 기준으로 넘김 / Then 0건으로 넘기지 않고 알린다."""
    with pytest.raises(ValueError, match="세부 단계 코드표에 없습니다"):
        build_deal_numbers(
            [],
            {},
            step_order=STEPS,
            opportunity_step="NOPE",
            min_sample_for_ratio=1,
            closed_window_days=365,
            now=NOW,
            tz=KST,
        )


def test_window_edge_is_counted():
    """Given 꼭 365일 전에 성사 / Then 기간 안으로 센다(그보다 하루 앞은 세지 않는다)."""
    edge = NOW - timedelta(days=365)
    inside = company(
        "in",
        [line("2025-11-29", "REACHED", saved=edge), line("2025-11-30", None, "WON", saved=edge)],
    )
    outside = company(
        "out",
        [
            line("2025-11-28", "REACHED", saved=edge - timedelta(days=1)),
            line("2025-11-29", None, "WON", saved=edge - timedelta(days=1)),
        ],
    )
    assert rates([inside, outside])["REACHED"].closed == 1
