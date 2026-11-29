"""#1025: 가상 입력·실제 SQLite·실제 API로 예상 거래 금액과 영업 실적 숫자를 본다.

외부 호출 없음. 금액은 모두 가상이다.
"""

from pytest_bdd import given, scenarios, then, when

from tests.unit.u7 import test_deal_estimates as support

dashboard_env = support.dashboard_env
deal_env = support.deal_env
scenarios("u7/deal_numbers.feature")

AMOUNT = {"revenueManwon": 8000, "costManwon": 6400}


@given("평가된 가상 회사 가운데 한 곳과 통화해 수요 확인 단계가 됐다", target_fixture="context")
def demand_confirmed(deal_env):
    client, (opp_id, *_rest) = deal_env
    support.demand_confirmed(client, opp_id, day="2026-10-20")
    detail = client.get(f"/api/v1/opportunities/{opp_id}").json()["data"]
    assert detail["records"]["salesStep"]["code"] == "DEMAND_CONFIRMED"
    return {"client": client, "opp_id": opp_id, "detail": detail}


@given("담당자가 예상 연 매출 8,000만 원과 예상 원가 6,400만 원을 적었다")
@when("담당자가 예상 연 매출 8,000만 원과 예상 원가 6,400만 원을 적으면")
def write_amount(context):
    context["saved"] = support.written(context["client"], context["opp_id"], AMOUNT)


@then("그 회사의 예상 이익은 1,600만 원 이익률 20%로 보이고 점수는 그대로다")
def profit_shown(context):
    client, opp_id, before = context["client"], context["opp_id"], context["detail"]
    current = support.read(client, opp_id)["current"]
    assert (current["revenueManwon"], current["costManwon"]) == (8000, 6400)
    assert (current["profitManwon"], current["marginPercent"]) == (1600, 20)
    after = client.get(f"/api/v1/opportunities/{opp_id}").json()["data"]
    assert (after["scores"], after["evalId"]) == (before["scores"], before["evalId"])
    assert after["records"]["salesStep"] == before["records"]["salesStep"]


@then("영업 실적 숫자에 새 영업기회 1건과 진행 중 예상 매출 8,000만 원이 보인다")
def numbers_shown(context):
    data = support.numbers(context["client"])
    assert data["newOpportunities"]["thisMonth"] == 1
    pipeline = data["pipeline"]
    assert (pipeline["companyCount"], pipeline["filledCount"]) == (1, 1)
    assert (pipeline["revenueManwon"], pipeline["profitManwon"]) == (8000, 1600)
    assert [row["step"] for row in pipeline["bySalesStep"]] == ["DEMAND_CONFIRMED"]
    assert pipeline["missing"] == []


@then("성사율은 표본이 모자라 비어 있고 기대 매출은 내지 않는다")
def expected_held(context):
    saved = context["saved"]
    assert saved["stage"]["salesStep"] == "DEMAND_CONFIRMED"
    assert saved["stage"]["winRate"] == {"won": 0, "closed": 0, "ratio": None}
    assert saved["expected"] is None
    pipeline = support.numbers(context["client"])["pipeline"]
    (row,) = pipeline["bySalesStep"]
    assert (row["expectedRevenueManwon"], row["expectedProfitManwon"]) == (None, None)
    assert (pipeline["expectedRevenueManwon"], pipeline["expectedProfitManwon"]) == (0, 0)
    assert (pipeline["heldOutCount"], pipeline["heldOutRevenueManwon"]) == (1, 8000)


@when("담당자가 예상 연 매출을 9,000만 원으로 고치면")
def change_amount(context):
    context["changed"] = support.written(
        context["client"], context["opp_id"], {"revenueManwon": 9000, "costManwon": 7000}
    )


@then("지금 값은 9,000만 원이고 8,000만 원은 지난 값으로 남으며 합계는 9,000만 원이다")
def history_kept(context):
    changed = context["changed"]
    assert changed["current"]["revenueManwon"] == 9000
    assert changed["history"] == [context["saved"]["current"]]
    assert support.rows() == [(8000, 6400, None), (9000, 7000, None)]
    assert support.numbers(context["client"])["pipeline"]["revenueManwon"] == 9000


@when("보기 전용 계정이 금액을 고치려 하면")
def viewer_writes(context):
    context["response"] = support.write(
        context["client"], context["opp_id"], {"revenueManwon": 1}, headers=support.VIEWER
    )


@then("거부되고 금액은 8,000만 원 그대로이며 보기 전용 계정도 그 값을 읽는다")
def viewer_refused(context):
    assert context["response"].status_code == 403
    assert support.rows() == [(8000, 6400, None)]
    seen = support.read(context["client"], context["opp_id"], support.VIEWER)
    assert seen["current"]["revenueManwon"] == 8000
