"""#1022: 영업 코치·MCP 도구가 저장해 둔 공시 재무를 읽는다(PM 결정 2026-11-30 "a,b,d 넣어줘").

A 회사 공시 재무 도구, B 비슷한 성사·거절 회사의 규모 한 줄, D 회사 찾기를 공시 연매출로 거르기.
시험 회사는 가상(A정밀 사본)이라 실제 재무 파일 규칙(공개 실제 후보만)으로는 값이 안 붙는다.
그래서 도구가 쓰는 "재무 파일에서 이 회사 값 꺼내기"만 바꿔 끼우고, 꺼내기 규칙은 따로 본다.
숫자는 공공 자료 모양의 지어낸 값이다.
"""

import json

import pytest

from geosan.api import annual_revenue, mcp_tools
from geosan.api.schemas import AnnualRevenue, FinancialAmount, FinancialMetrics
from geosan.opportunity.models import Customer, Opportunity
from geosan.rules.codes import Purpose, SecurityGrade
from tests.unit.u7 import test_mcp_server as base

mcp_env = base.mcp_env
dashboard_env = base.dashboard_env
assistant_env = base.assistant_env
call = base.call
text_of = base.text_of
mcp_logs = base.mcp_logs
name_of = base.name_of

FSC = "https://www.data.go.kr/data/15043459/openapi.do"


def revenue(amount: str, year: int = 2025) -> AnnualRevenue:
    return AnnualRevenue(
        amount_krw=amount, fiscal_year=year, source_name="금융위원회 기업 재무정보", source_url=FSC
    )


def amount(value: str, year: int = 2025) -> FinancialAmount:
    return FinancialAmount(
        amount_krw=value,
        fiscal_year=year,
        source_name="금융위원회 기업 재무정보",
        source_url=FSC,
        statement_scope="OFS",
    )


FULL = (
    revenue("2857247000"),
    FinancialMetrics(
        operating_profit=amount("231434000"),
        net_income=amount("86853000"),
        total_assets=amount("5508777000"),
        total_liabilities=amount("3267666000"),
    ),
)


@pytest.fixture
def with_financials(mcp_env, monkeypatch):
    """b는 재무가 다 있고(28.6억), c는 연매출만(82.5억), a·d는 공시 재무 없음."""
    server, opp_ids = mcp_env
    _a, b, c, _d = opp_ids
    table = {b: FULL, c: (revenue("8250000000"), None)}

    def fake(_rows, opportunity, _customer):
        return table.get(opportunity.opp_id, (None, None))

    monkeypatch.setattr(mcp_tools, "load_financial_snapshot", lambda _session: {})
    monkeypatch.setattr(mcp_tools, "financials_from_snapshot", fake)
    return server, opp_ids


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("2857247000", "28.6억"),
        ("3200000000", "32억"),
        ("86853000", "8,685만"),
        ("-1234567", "-123만"),
        ("1500000000000", "1.5조"),
        ("5000", "5,000원"),
    ],
)
def test_krw_short_matches_detail_card(value, expected):
    assert mcp_tools.krw_short(value) == expected


def test_company_financials_lists_amounts_ratios_and_source(with_financials):
    """Given 재무가 다 있는 b / When 회사 공시 재무
    Then 억·만 단위, 같은 해 비율, 출처 한 줄, 전송 기록 1행."""
    server, opp_ids = with_financials
    b = opp_ids[1]
    text, is_error = text_of(call(server, "company_financials", {"oppId": b}))
    assert not is_error, text
    assert f"oppId {b}" in text
    assert "- 연매출 28.6억(2025년 결산)" in text
    assert "- 영업이익 2.3억(2025년 결산 · 개별) · 매출의 8%" in text
    assert "- 순이익 8,685만(2025년 결산 · 개별)" in text
    assert "- 부채 32.7억(2025년 결산 · 개별) · 자산의 59%" in text
    assert "출처: 금융위원회 기업 재무정보" in text
    assert "대표" not in text
    assert mcp_logs() == [(b, "MCP_TOOL", "ALLOWED", 1)]


def test_company_financials_without_filings_says_so(with_financials):
    server, opp_ids = with_financials
    a = opp_ids[0]
    text, is_error = text_of(call(server, "company_financials", {"oppId": a}))
    assert not is_error, text
    assert mcp_tools.NO_FINANCIALS in text
    assert "연매출" not in text.split("공시 재무(")[1]


def test_find_companies_filters_by_revenue_and_shows_it(with_financials):
    """Given b 28.6억·c 82.5억·a·d 없음 / When 30억 이상
    Then c만, 공시 재무가 없는 2곳은 뺐다고 알린다."""
    server, opp_ids = with_financials
    a, b, c, _d = opp_ids
    text, is_error = text_of(call(server, "find_companies", {"minRevenueEok": 30}))
    assert not is_error, text
    assert text.startswith("찾은 회사 1곳 · 연매출 30억 이상(공시 재무가 없는 회사 2곳은 뺌)")
    assert name_of(c) in text and "연매출 82.5억(2025년 결산)" in text
    assert name_of(b) not in text and name_of(a) not in text

    text, _ = text_of(call(server, "find_companies", {"maxRevenueEok": 50}, request_id=2))
    assert name_of(b) in text and name_of(c) not in text

    # 거르지 않으면 모두 나오고, 연매출이 있는 회사엔 한 칸이 붙는다.
    text, _ = text_of(call(server, "find_companies", {}, request_id=3))
    assert text.startswith("찾은 회사 4곳") and "연매출 28.6억(2025년 결산)" in text


@pytest.mark.parametrize(
    "arguments",
    [
        {"minRevenueEok": -1},
        {"maxRevenueEok": "30"},
        {"minRevenueEok": True},
        {"minRevenueEok": 50, "maxRevenueEok": 10},
    ],
)
def test_find_companies_rejects_bad_revenue_bounds(with_financials, arguments):
    server, _ = with_financials
    text, is_error = text_of(call(server, "find_companies", arguments))
    assert is_error, text
    assert mcp_logs() == []


def test_similar_won_and_lost_show_size(with_financials):
    """Given 성사 b(28.6억)·거절 c(82.5억) / When a 기준 비슷한 회사 / Then 회사마다 규모 한 줄."""
    server, opp_ids = with_financials
    a = opp_ids[0]
    text, _ = text_of(call(server, "similar_won", {"oppId": a}))
    assert "  규모: 연매출 28.6억(2025년 결산)" in text
    text, _ = text_of(call(server, "similar_lost", {"oppId": a}, request_id=2))
    assert "  규모: 연매출 82.5억(2025년 결산)" in text


def test_company_financials_respects_the_sales_record_switch(with_financials):
    server, opp_ids = with_financials
    base.support.use_external_ai(salesRecordsEnabled=False)
    text, is_error = text_of(call(server, "company_financials", {"oppId": opp_ids[1]}))
    assert is_error and "28.6억" not in text


def _company():
    customer = Customer(
        customer_id="cust-1",
        name="(주)시험정공",
        address="충청남도 천안시 동남구 시험로 1",
        is_virtual=False,
        security_grade=SecurityGrade.PUBLIC,
    )
    opportunity = Opportunity(
        opp_id="opp-1", customer_id="cust-1", is_virtual=False, purpose=Purpose.NEW_PROPOSAL
    )
    return opportunity, customer


def test_financials_from_snapshot_uses_the_same_company_rule():
    """Given 재무 파일 행 / When 꺼내기 / Then 고객 ID·이름·주소가 같은 공개 실제 후보만."""
    rows = json.loads(
        json.dumps(
            {
                "cust-1": {
                    "name": "(주)시험정공",
                    "address": "충청남도 천안시 동남구 시험로 1",
                    "annualRevenue": {
                        "amountKrw": "2857247000",
                        "fiscalYear": 2025,
                        "sourceName": "금융위원회 기업 재무정보",
                        "sourceUrl": FSC,
                    },
                }
            }
        )
    )
    opportunity, customer = _company()
    found, metrics = annual_revenue.financials_from_snapshot(rows, opportunity, customer)
    assert found is not None and found.amount_krw == "2857247000" and metrics is None

    opportunity, customer = _company()
    customer.address = "다른 주소"
    assert annual_revenue.financials_from_snapshot(rows, opportunity, customer) == (None, None)

    opportunity, customer = _company()
    opportunity.is_virtual = True
    assert annual_revenue.financials_from_snapshot(rows, opportunity, customer) == (None, None)

    opportunity, customer = _company()
    assert annual_revenue.financials_from_snapshot(None, opportunity, customer) == (None, None)
