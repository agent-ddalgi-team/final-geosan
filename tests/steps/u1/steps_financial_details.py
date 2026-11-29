"""#1018 재무 상세를 실제 임시 DB와 상세 API로 검증한다."""

import json
from pathlib import Path

from pytest_bdd import given, then, when

from geosan.opportunity.models import Customer, Opportunity
from geosan.storage.session import session_scope
from tests.unit.u1.test_api_routes import api_env  # noqa: F401


@given("신규 거래처 후보와 주소가 일치하는 결산 자료가 저장돼 있다", target_fixture="finances")
def saved_financial_details(api_env):  # noqa: F811
    _, opp_id, _ = api_env
    with session_scope() as session:
        opportunity = session.get(Opportunity, opp_id)
        customer = session.get(Customer, opportunity.customer_id)
        opportunity.is_virtual = customer.is_virtual = False
        opportunity.purpose = "NEW_PROPOSAL"
        customer.security_grade = "PUBLIC"
        customer_id, name, address = customer.customer_id, customer.name, customer.address
        snapshot = Path(session.get_bind().url.database).with_suffix(".annual-revenue.json")

    source = {
        "fiscalYear": 2025,
        "sourceName": "DART 공시 원문",
        "sourceUrl": "https://dart.fss.or.kr/dsaf001/main.do?rcpNo=20260401000661",
    }
    expected = {
        "annualRevenue": {"amountKrw": "1000000000", **source},
        "financialMetrics": {
            key: {"amountKrw": str(amount), "statementScope": "OFS", **source}
            for key, amount in {
                "operatingProfit": 5000000,
                "netIncome": -1000000,
                "totalAssets": 200000000,
                "totalLiabilities": 150000000,
            }.items()
        },
    }
    snapshot.write_text(
        json.dumps({customer_id: {"name": name, "address": address, **expected}}), encoding="utf-8"
    )
    return expected


@when("담당자가 그 거래처의 상세를 조회하면", target_fixture="financial_detail")
def fetch_financial_detail(api_env):  # noqa: F811
    client, opp_id, _ = api_env
    response = client.get(f"/api/v1/opportunities/{opp_id}")
    assert response.status_code == 200
    return response.json()["data"]


@then("확인한 재무 금액과 결산연도와 출처가 보인다")
def financial_details_visible(finances, financial_detail):
    for field, expected in finances.items():
        assert financial_detail[field] == expected
