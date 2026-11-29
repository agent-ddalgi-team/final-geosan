"""#997 2단계: 메모에서 뽑은 사실 올리기·고치기·내리기를 실제 임시 DB·실제 API로 본다.

외부 AI는 가짜 응답이다(실제 호출 없음). 메모의 사람 이름·전화는 모두 지어낸 것이다.
"""

from pytest_bdd import given, scenarios, then, when

from tests.unit.u7 import test_memo_facts as facts
from tests.unit.u7 import test_memo_read as memo
from tests.unit.u7 import test_sales_assistant as support

dashboard_env = support.dashboard_env
assistant_env = support.assistant_env
memo_env = memo.memo_env
scenarios("u7/memo_facts.feature")

FACT = "수요일에 샘플을 받기로 함"
FIXED = "목요일에 샘플을 받기로 함"


@given(
    f'가상 회사의 메모를 AI가 읽어 "{FACT}"이라는 사실을 뽑아 주었다',
    target_fixture="context",
)
def fact_proposed(memo_env):
    client, opp_ids, fake, target, _ = memo_env
    opp_id = opp_ids[0]
    before = facts.detail(client, opp_id)
    fake.answer = memo.reading(proposals=[memo.fact(FACT)])
    response = memo.memo_read(client, opp_id, target)
    assert response.status_code == 200, response.text
    (proposal,) = response.json()["data"]["proposals"]
    assert proposal == memo.fact_view(FACT)
    # 뽑힌 사실은 제안일 뿐이다: 확인하기 전에는 기업 상세에 없다.
    assert facts.facts_of(client, opp_id) == [] and facts.rows() == []
    return {
        "client": client,
        "opp_id": opp_id,
        "fake": fake,
        "target": target,
        "proposal": proposal,
        "before": before,
    }


@given("담당자가 그 사실을 올리기로 확인했다")
@when("담당자가 그 사실을 올리기로 확인하면")
def confirm(context):
    context["saved"] = facts.saved(
        context["client"],
        context["opp_id"],
        facts.item(context["target"], context["proposal"]["text"]),
    )


@then("기업 상세의 확인한 것에 그 글과 출처 메모가 보이고 점수와 영업 단계는 그대로다")
def shown_with_source(context):
    client, opp_id, before = context["client"], context["opp_id"], context["before"]
    after = facts.detail(client, opp_id)
    (fact,) = after["records"]["memoFacts"]
    assert fact == context["saved"][0]
    assert (fact["text"], fact["edited"], fact["staffKey"]) == (FACT, False, "park-lee")
    # 출처는 읽은 그 메모의 활동 이력 줄이다.
    assert (fact["sourceRecordKind"], fact["sourceRecordId"]) == ("NOTE", context["target"])
    assert ("NOTE", context["target"]) in [
        (row.get("recordKind"), row.get("recordId")) for row in facts.activity(client, opp_id)
    ]
    assert (after["scores"], after["evalId"]) == (before["scores"], before["evalId"])
    assert after["records"]["salesStep"] == before["records"]["salesStep"]
    assert after["records"]["outcome"] == before["records"]["outcome"]


@when(f'담당자가 올린 글을 "{FIXED}"으로 고치면')
def fix_text(context):
    (fact,) = context["saved"]
    context["saved"] = facts.saved(
        context["client"],
        context["opp_id"],
        facts.item(context["target"], FIXED, factKey=fact["factKey"]),
    )


@then(f'기업 상세의 확인한 것에 "{FIXED}"이 고친 글로 보인다')
def fixed_text_shown(context):
    (fact,) = facts.facts_of(context["client"], context["opp_id"])
    assert (fact["text"], fact["edited"]) == (FIXED, True)
    assert fact["sourceRecordId"] == context["target"]


@when("담당자가 그 글을 내리면")
def take_down(context):
    (fact,) = context["saved"]
    context["saved"] = facts.saved(
        context["client"],
        context["opp_id"],
        facts.item(context["target"], fact["text"], decision="HIDDEN", factKey=fact["factKey"]),
    )


@then("기업 상세의 확인한 것에서 그 글이 사라지고 AI는 다시 불리지 않았다")
def gone_without_another_ai_call(context):
    assert facts.facts_of(context["client"], context["opp_id"]) == []
    assert [row[2] for row in facts.rows()] == ["SHOWN", "SHOWN", "HIDDEN"]
    # 올리기·고치기·내리기는 AI를 부르지 않는다: 메모 읽기 한 번의 호출·전송 기록뿐이다.
    assert len(context["fake"].payloads) == 1
    assert support.logs() == [(context["opp_id"], "SALES_RECORD", "ALLOWED", 1)]
