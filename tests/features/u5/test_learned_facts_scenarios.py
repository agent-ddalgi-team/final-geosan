"""#997: 가상 입력·실제 SQLite·실제 API로 "알아낸 것 올리기·고치기"를 본다. 외부 호출 없음."""

from pytest_bdd import given, scenarios, then, when

from tests.unit.u1 import test_learned_facts as support
from tests.unit.u1 import test_sales_records as records

records_env = records.records_env
scenarios("u5/learned_facts.feature")


@given(
    '평가된 가상 회사와 통화해 지금 도금 방식으로 "외주 줌"을 저장했다', target_fixture="context"
)
def heard_outsourced(records_env):
    client, opp_id = records_env
    support.save(
        client, opp_id, support.contact(answers=[support.OUTSOURCED], attemptedAt="2026-10-20")
    )
    before = support.detail(client, opp_id)
    assert before["records"]["learnedFacts"][0]["decision"] is None
    return {
        "client": client,
        "opp_id": opp_id,
        "before": before,
        "activity_before": support.activity(client, opp_id),
    }


@given("담당자가 그 답을 올리기로 확인했다")
@when("담당자가 그 답을 올리기로 확인하면")
def confirm(context):
    context["saved"] = support.decided(
        context["client"], context["opp_id"], support.one(support.OUTSOURCED)
    )


@then(
    '기업 상세의 알아낸 것에 "외주 줌"이 올림으로 보이고 그 통화 기록으로 이어지며 점수는 그대로다'
)
def shown(context):
    client, opp_id, before = context["client"], context["opp_id"], context["before"]
    after = support.detail(client, opp_id)
    (fact,) = after["records"]["learnedFacts"]
    assert fact == context["saved"][0]
    assert (fact["answer"], fact["decision"], fact["decidedBy"]) == (
        "외주 처리",
        "SHOWN",
        "park-lee",
    )
    assert fact["keyword"] == "지금 도금 방식"
    assert [fact["recordId"]] == support.contact_record_ids(client, opp_id)
    assert (after["scores"], after["evalId"]) == (before["scores"], before["evalId"])
    assert after["records"]["salesStep"] == before["records"]["salesStep"]


@when('나중 통화에서 "직접 함"을 저장하면')
def heard_in_house(context):
    support.save(
        context["client"],
        context["opp_id"],
        support.contact(answers=[support.IN_HOUSE], attemptedAt="2026-10-27"),
    )


@then('기업 상세의 알아낸 것은 "직접 함"이 결정 전으로 보이고 옛 답으로는 올릴 수 없다')
def undecided_again(context):
    client, opp_id = context["client"], context["opp_id"]
    (fact,) = support.facts_of(client, opp_id)
    assert (fact["answer"], fact["day"]) == ("자체 처리", "2026-10-27")
    assert (fact["decision"], fact["decidedAt"], fact["decidedBy"]) == (None, None, None)
    stale = support.decide(client, opp_id, support.one(support.OUTSOURCED))
    assert stale.status_code == 409 and stale.json()["error"]["kind"] == "STALE_VALUE"
    assert support.fact_of(client, opp_id)["decision"] is None


@when('담당자가 올린 것을 "직접 함"으로 고치면')
def correct(context):
    context["saved"] = support.decided(
        context["client"],
        context["opp_id"],
        support.one(support.OUTSOURCED, correctedAnswerId="IN_HOUSE"),
    )


@then('기업 상세에는 "직접 함"이 고친 값으로 보이고 통화 기록의 답과 세부 단계와 점수는 그대로다')
def corrected(context):
    client, opp_id, before = context["client"], context["opp_id"], context["before"]
    after = support.detail(client, opp_id)
    (fact,) = after["records"]["learnedFacts"]
    assert (fact["answer"], fact["corrected"], fact["decision"]) == ("자체 처리", True, "SHOWN")
    assert (fact["heardAnswerId"], fact["heardAnswer"]) == ("OUTSOURCED", "외주 처리")
    step = after["records"]["salesStep"]
    assert step == before["records"]["salesStep"]
    assert [item["answer"] for item in step["known"]] == ["외주 처리"]
    assert step["code"] == "DEMAND_CONFIRMED"
    assert (after["scores"], after["evalId"]) == (before["scores"], before["evalId"])
    assert support.activity(client, opp_id) == context["activity_before"]
