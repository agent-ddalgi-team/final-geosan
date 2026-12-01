"""#997: 통화로 알아낸 것을 담당자 확인 뒤 기업 정보에 올리고, 올린 것을 다른 보기로 고친다.

가상 입력(A정밀 가상 사례)·실제 임시 DB(SQLite)·실제 API로 확인한다. 외부 호출 없음.
담당자 키는 예시 설정의 역할 이름이다(영업 담당 park-lee, 검수 담당 kim-gwajang, 보기 전용 viewer).
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from alembic import command
from sqlalchemy import func, literal_column, select

from geosan.api.routes import records as records_route
from geosan.api.routes.learned_facts import MAX_DECISIONS, is_learnable
from geosan.config.sales_questions import load_sales_questions
from geosan.evaluation.models import EvaluationRun
from geosan.evidence.transfer import TransferLog
from geosan.records.models import LearnedFact, Note, Outcome, OutcomeAnswer
from geosan.rules.codes import LearnedFactDecision
from geosan.storage.migrate import alembic_config, current_revisions, downgrade, upgrade_to_head
from geosan.storage.session import session_scope
from tests.unit.u1 import test_sales_questions as questions
from tests.unit.u1 import test_sales_records as support

records_env = support.records_env
contact = questions.contact
save = questions.save

QUESTIONS_FILE = "examples/sales-questions.yaml"
BEFORE = "rec_021"
HEAD = "rec_024"
# 이 표(rec_022) 뒤의 이전 파일이 더한 표. 최신으로 올리면 같이 생긴다
# (#997 2단계 rec_023, #1025 rec_024).
LATER_TABLES = {"rec_memo_fact", "rec_deal_estimate"}
OUTSOURCED = ("PLATING_NOW", "OUTSOURCED")
IN_HOUSE = ("PLATING_NOW", "IN_HOUSE")


def detail(client, opp_id):
    return client.get(f"/api/v1/opportunities/{opp_id}").json()["data"]


def facts_of(client, opp_id):
    return detail(client, opp_id)["records"]["learnedFacts"]


def fact_of(client, opp_id, question_id="PLATING_NOW"):
    return next(item for item in facts_of(client, opp_id) if item["questionId"] == question_id)


def one(pair, decision="SHOWN", **extra):
    return {"questionId": pair[0], "answerId": pair[1], "decision": decision, **extra}


def decide(client, opp_id, *decisions, staff="park-lee"):
    return support.post(client, opp_id, "learned-facts", {"decisions": list(decisions)}, staff)


def decided(client, opp_id, *decisions, staff="park-lee"):
    response = decide(client, opp_id, *decisions, staff=staff)
    assert response.status_code == 200, response.text
    return response.json()["data"]["learnedFacts"]


def saved_rows():
    """저장된 결정 행(저장 순서)."""
    with session_scope() as session:
        rows = session.scalars(select(LearnedFact).order_by(literal_column("rowid")))
        return [
            (row.question_id, row.answer_id, row.decision, row.corrected_answer_id) for row in rows
        ]


def activity(client, opp_id):
    return client.get(f"/api/v1/opportunities/{opp_id}/activity").json()["data"]


def contact_record_ids(client, opp_id):
    """접촉 줄의 기록 번호. 활동 이력은 최근 것부터라 가장 최근 접촉이 맨 앞이다."""
    return [
        item["recordId"] for item in activity(client, opp_id) if item["recordKind"] == "OUTCOME"
    ]


def counts():
    """결정 저장이 건드리면 안 되는 표들의 행 수."""
    with session_scope() as session:
        return {
            model.__tablename__: session.scalar(select(func.count()).select_from(model))
            for model in (EvaluationRun, Note, Outcome, OutcomeAnswer, TransferLog)
        }


# ---------------------------------------------------------------------------
# 대상 질문과 목록 모양


def test_decision_codes_match_the_contract():
    """계약 C0 learnedFactDecision: [SHOWN, HIDDEN]."""
    assert list(LearnedFactDecision) == ["SHOWN", "HIDDEN"]


def test_only_step_fact_questions_are_learnable():
    """질문 파일에서 단계별 사실 질문만 대상이다(접촉마다 묻는 질문·회사 값 확인 질문 제외)."""
    file = load_sales_questions(QUESTIONS_FILE)
    learnable = {question.id for question in file.questions if is_learnable(question)}
    assert {"PLATING_NOW", "SWITCH_INTENT", "PLATER_DECIDER", "QUOTE_REQUEST"} <= learnable
    # 접촉마다 묻는 질문(step ALL)
    assert not {"WHO_FIRST", "NEXT_ACTION", "CLOSE_RESULT", "LOST_REASON"} & learnable
    # 공정·산업·소재 확인(choices)
    assert not {"CONFIRM_PROCESS", "CONFIRM_INDUSTRY", "CONFIRM_MATERIAL"} & learnable


def test_no_answers_gives_an_empty_list(records_env):
    client, opp_id = records_env
    assert facts_of(client, opp_id) == []
    save(client, opp_id, contact(result="ABSENT"))
    assert facts_of(client, opp_id) == []


def test_list_shows_only_target_questions_in_file_order_before_any_decision(records_env):
    """Given 대상 질문·접촉마다 묻는 질문·공정 확인을 함께 답한 통화 / When 상세를 읽음
    / Then 대상 질문의 답만 질문 파일 순서로, 결정 전(null)으로 보인다. 알아낸 것(known)은 그대로다.
    """
    client, opp_id = records_env
    save(
        client,
        opp_id,
        contact(
            answers=[
                ("NEXT_ACTION", "VISIT"),
                ("WHO_FIRST", "THEIRS"),
                ("CONFIRM_PROCESS", "ZINC_PLATING"),
                OUTSOURCED,
                ("WHO_TALKED", "RIGHT_PERSON"),
            ]
        ),
    )
    facts = facts_of(client, opp_id)
    assert [item["questionId"] for item in facts] == ["WHO_TALKED", "PLATING_NOW"]
    (record_id,) = contact_record_ids(client, opp_id)
    assert facts[1] == {
        "questionId": "PLATING_NOW",
        "question": "지금 도금은 어떻게 하나요?",
        "keyword": "지금 도금 방식",
        "answerId": "OUTSOURCED",
        "answer": "외주 처리",
        "corrected": False,
        "heardAnswerId": "OUTSOURCED",
        "heardAnswer": "외주 처리",
        "day": "2026-10-20",
        "method": "CALL",
        "recordId": record_id,
        "staffKey": "park-lee",
        "staffName": "영업 담당",
        "decision": None,
        "decidedAt": None,
        "decidedBy": None,
    }
    known = detail(client, opp_id)["records"]["salesStep"]["known"]
    assert {item["questionId"] for item in known} >= {"NEXT_ACTION", "WHO_FIRST", "CONFIRM_PROCESS"}
    # 알아낸 것(known)의 한 줄 모양은 그대로다(새 칸을 더하지 않았다).
    assert set(known[0]) == {"questionId", "question", "answerId", "answer", "at", "by"}


def test_question_without_keyword_gives_null_keyword(records_env):
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[("INTEREST", "HIGH")]))
    fact = fact_of(client, opp_id, "INTEREST")
    assert fact["keyword"] is None and fact["answer"] == "높음"


def test_record_id_is_the_activity_line_of_that_contact(records_env):
    """Given 통화 두 번(다른 질문) / When 목록을 읽음 / Then 줄마다 그 답을 들은 접촉의 활동 이력 줄
    번호(recordKind OUTCOME · recordId)와 그 접촉의 날짜·방법을 싣는다."""
    client, opp_id = records_env
    save(
        client, opp_id, contact(answers=[("WHO_TALKED", "RIGHT_PERSON")], attemptedAt="2026-10-18")
    )
    save(client, opp_id, contact(answers=[OUTSOURCED], method="VISIT", attemptedAt="2026-10-21"))
    later, earlier = contact_record_ids(client, opp_id)
    who, plating = facts_of(client, opp_id)
    assert (who["recordId"], who["day"], who["method"]) == (earlier, "2026-10-18", "CALL")
    assert (plating["recordId"], plating["day"], plating["method"]) == (
        later,
        "2026-10-21",
        "VISIT",
    )
    assert later != earlier


# ---------------------------------------------------------------------------
# 결정 저장: 덧붙이기만, 마지막 행이 현재 값


def test_show_then_hide_appends_rows_and_the_last_row_wins(records_env):
    """Given 결정 전 답 / When 올림 저장 뒤 올리지 않음으로 다시 저장 / Then 값이 차례로 바뀌고
    행은 지워지지 않고 2줄이며 누가·언제 정했는지 보인다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    assert fact_of(client, opp_id)["decision"] is None
    shown = decided(client, opp_id, one(OUTSOURCED))
    assert [(item["questionId"], item["decision"]) for item in shown] == [("PLATING_NOW", "SHOWN")]
    fact = fact_of(client, opp_id)
    assert fact == shown[0]
    assert fact["decidedBy"] == "park-lee" and fact["decidedAt"] is not None
    hidden = decided(client, opp_id, one(OUTSOURCED, "HIDDEN"), staff="kim-gwajang")
    assert (hidden[0]["decision"], hidden[0]["decidedBy"]) == ("HIDDEN", "kim-gwajang")
    assert fact_of(client, opp_id)["decision"] == "HIDDEN"
    # 그 답을 들은 접촉을 저장한 사람은 그대로다(결정한 사람과 따로 보인다).
    assert fact_of(client, opp_id)["staffKey"] == "park-lee"
    assert saved_rows() == [
        ("PLATING_NOW", "OUTSOURCED", "SHOWN", None),
        ("PLATING_NOW", "OUTSOURCED", "HIDDEN", None),
    ]


def test_several_decisions_are_saved_together(records_env):
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[("WHO_TALKED", "RIGHT_PERSON"), OUTSOURCED]))
    facts = decided(client, opp_id, one(OUTSOURCED), one(("WHO_TALKED", "RIGHT_PERSON"), "HIDDEN"))
    assert [(item["questionId"], item["decision"]) for item in facts] == [
        ("WHO_TALKED", "HIDDEN"),
        ("PLATING_NOW", "SHOWN"),
    ]
    assert len(saved_rows()) == 2


def test_new_different_answer_needs_confirmation_again_and_same_answer_keeps_it(records_env):
    """Given '외주 처리'를 올림 / When 같은 답이 다시 저장됨 → 다른 답 '자체 처리'가 저장됨
    / Then 같은 답이면 결정이 그대로이고, 다른 답이면 결정 전(null)으로 돌아간다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED], attemptedAt="2026-10-20"))
    decided(client, opp_id, one(OUTSOURCED))
    save(client, opp_id, contact(answers=[OUTSOURCED], attemptedAt="2026-10-22"))
    fact = fact_of(client, opp_id)
    assert (fact["decision"], fact["day"]) == ("SHOWN", "2026-10-22")
    save(client, opp_id, contact(answers=[IN_HOUSE], attemptedAt="2026-10-23"))
    fact = fact_of(client, opp_id)
    assert (fact["answerId"], fact["answer"], fact["day"]) == (
        "IN_HOUSE",
        "자체 처리",
        "2026-10-23",
    )
    assert (fact["decision"], fact["decidedAt"], fact["decidedBy"]) == (None, None, None)
    # 앞선 결정 행은 그대로 남아 있다(지우지 않는다).
    assert saved_rows() == [("PLATING_NOW", "OUTSOURCED", "SHOWN", None)]


def test_stale_answer_is_rejected_and_nothing_is_saved(records_env):
    """Given 화면이 '외주 처리'를 보는 사이 답이 '자체 처리'로 바뀜 / When 옛 답으로 올리기
    / Then 409(그 사이 바뀜)이고, 같은 요청의 맞는 결정도 저장되지 않는다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED, ("WHO_TALKED", "RIGHT_PERSON")]))
    save(client, opp_id, contact(answers=[IN_HOUSE], attemptedAt="2026-10-23"))
    response = decide(client, opp_id, one(("WHO_TALKED", "RIGHT_PERSON")), one(OUTSOURCED))
    assert response.status_code == 409, response.text
    assert response.json()["error"]["kind"] == "STALE_VALUE"
    # 아직 한 번도 답하지 않은 질문도 "지금 알아낸 것"과 달라 같은 거부다.
    never = decide(client, opp_id, one(("QUOTE_REQUEST", "QUOTE")))
    assert never.status_code == 409 and never.json()["error"]["kind"] == "STALE_VALUE"
    assert saved_rows() == []
    assert all(item["decision"] is None for item in facts_of(client, opp_id))


def test_cancelled_contact_answer_follows_the_known_answers(records_env):
    """Given '자체 처리' 통화 뒤 '외주 처리' 통화를 기록함
    / When '외주 처리' 통화를 잘못 입력으로 취소
    / Then 목록은 알아낸 것과 같이 앞 통화의 '자체 처리'(결정 전)으로 돌아간다.
    취소된 답으로는 올릴 수 없다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[IN_HOUSE], attemptedAt="2026-10-18"))
    save(client, opp_id, contact(answers=[OUTSOURCED], attemptedAt="2026-10-21"))
    decided(client, opp_id, one(OUTSOURCED))
    later, earlier = contact_record_ids(client, opp_id)
    assert support.post(client, opp_id, f"records/{later}/cancel", {}).status_code == 200
    fact = fact_of(client, opp_id)
    assert (fact["answerId"], fact["recordId"], fact["decision"]) == ("IN_HOUSE", earlier, None)
    assert decide(client, opp_id, one(OUTSOURCED)).status_code == 409
    assert support.post(client, opp_id, f"records/{earlier}/cancel", {}).status_code == 200
    assert facts_of(client, opp_id) == []
    assert detail(client, opp_id)["records"]["salesStep"]["known"] == []


# ---------------------------------------------------------------------------
# 거부되는 요청


@pytest.mark.parametrize(
    ("decisions", "path"),
    [
        ([one(("NO_SUCH_QUESTION", "YES"))], "decisions[0].questionId"),  # 없는 질문
        ([one(("NEXT_ACTION", "VISIT"))], "decisions[0].questionId"),  # 접촉마다 묻는 질문
        ([one(("CONFIRM_PROCESS", "ZINC_PLATING"))], "decisions[0].questionId"),  # 공정 확인
        ([one(("PLATING_NOW", "NO_SUCH_ANSWER"))], "decisions[0].answerId"),  # 없는 보기
        (
            [one(OUTSOURCED), one(OUTSOURCED, "HIDDEN")],
            "decisions[1].questionId",
        ),  # 같은 질문 두 번
    ],
)
def test_wrong_question_or_answer_is_400_with_the_field_and_nothing_is_saved(
    records_env, decisions, path
):
    client, opp_id = records_env
    save(
        client,
        opp_id,
        contact(
            answers=[OUTSOURCED, ("NEXT_ACTION", "VISIT"), ("CONFIRM_PROCESS", "ZINC_PLATING")]
        ),
    )
    response = decide(client, opp_id, *decisions)
    assert response.status_code == 400, response.text
    assert [field["path"] for field in response.json()["error"]["fields"]] == [path]
    assert saved_rows() == []


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"decisions": []},
        {"decisions": [one(OUTSOURCED)] * (MAX_DECISIONS + 1)},
        {"decisions": [one(OUTSOURCED, "MAYBE")]},
        {"decisions": [{"questionId": "PLATING_NOW", "decision": "SHOWN"}]},
        {"decisions": [one(OUTSOURCED, memo="메모는 올리지 않는다(가상)")]},
        {"decisions": [one(OUTSOURCED)], "evalId": "eval-x"},
        {"decisions": [one(OUTSOURCED, correctedAnswerId="")]},  # 고친 값이 빈 글
    ],
)
def test_wrong_shape_is_400_and_nothing_is_saved(records_env, body):
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    response = support.post(client, opp_id, "learned-facts", body)
    assert response.status_code == 400, response.text
    assert saved_rows() == []


@pytest.mark.parametrize("staff", ["viewer", "unknown", None])
def test_viewer_and_missing_key_cannot_decide(records_env, staff):
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    headers = {"X-Staff-Key": staff} if staff else {}
    response = client.post(
        f"/api/v1/opportunities/{opp_id}/learned-facts",
        json={"decisions": [one(OUTSOURCED)]},
        headers=headers,
    )
    assert response.status_code == 403, response.text
    assert saved_rows() == []
    # 보기 전용도 목록은 읽을 수 있다(상세 응답).
    assert fact_of(client, opp_id)["decision"] is None


def test_unknown_opportunity_is_404(records_env):
    client, _ = records_env
    assert decide(client, "opp-missing", one(OUTSOURCED)).status_code == 404
    assert saved_rows() == []


# ---------------------------------------------------------------------------
# 점수·단계·기록에 영향 없음


def test_decisions_do_not_change_scores_steps_evaluations_or_other_records(records_env):
    """Given 견적 요청까지 간 회사 / When 올림·올리지 않음·고침을 저장
    / Then 점수·평가 번호·세부 단계·큰 단계·카드·활동 이력이 앞뒤로 같고,
    재평가·변경 기록·외부 전송 기록이 늘지 않는다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED, ("QUOTE_REQUEST", "QUOTE")]))
    before = detail(client, opp_id)
    before_card = questions.card_of(client, opp_id)
    before_activity = activity(client, opp_id)
    before_counts = counts()
    assert before["records"]["salesStep"]["code"] == "MATERIAL_QUOTE"
    decided(client, opp_id, one(OUTSOURCED), one(("QUOTE_REQUEST", "QUOTE"), "HIDDEN"))
    decided(client, opp_id, one(OUTSOURCED, correctedAnswerId="IN_HOUSE"))
    after = detail(client, opp_id)
    assert [item["decision"] for item in after["records"]["learnedFacts"]] == ["SHOWN", "HIDDEN"]
    before["records"].pop("learnedFacts")
    after["records"].pop("learnedFacts")
    assert after == before
    assert after["scores"] is not None and after["records"]["outcome"]["status"] == (
        "SAMPLE_OR_REGISTRATION_APPROVED"
    )
    assert questions.card_of(client, opp_id) == before_card
    assert activity(client, opp_id) == before_activity
    assert counts() == before_counts
    assert len(saved_rows()) == 3


# ---------------------------------------------------------------------------
# [고치기]: 올린 것을 다른 보기로 바꾼다


def test_corrected_answer_is_shown_and_the_heard_answer_is_kept(records_env):
    """Given 통화에서 '외주 처리'를 확인함 / When '자체 처리'로 수정함
    / Then 목록에는 '자체 처리'가 표시되고, 들은 답은 '외주 처리'로 남는다.
    알아낸 것·세부 단계·점수는 통화 기록의 답을 유지한다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    before = detail(client, opp_id)
    (fact,) = decided(client, opp_id, one(OUTSOURCED, correctedAnswerId="IN_HOUSE"))
    assert (fact["answerId"], fact["answer"], fact["corrected"]) == ("IN_HOUSE", "자체 처리", True)
    assert (fact["heardAnswerId"], fact["heardAnswer"]) == ("OUTSOURCED", "외주 처리")
    assert (fact["decision"], fact["decidedBy"]) == ("SHOWN", "park-lee")
    after = detail(client, opp_id)
    assert after["records"]["learnedFacts"] == [fact]
    step = after["records"]["salesStep"]
    assert step == before["records"]["salesStep"]
    assert step["code"] == "DEMAND_CONFIRMED"  # '외주 처리'로 간 단계 그대로
    assert [(item["answerId"], item["answer"]) for item in step["known"]] == [
        ("OUTSOURCED", "외주 처리")
    ]
    assert (after["scores"], after["evalId"]) == (before["scores"], before["evalId"])
    with session_scope() as session:
        heard = session.scalars(select(OutcomeAnswer.answer_id)).all()
    assert heard == ["OUTSOURCED"]  # 통화 기록의 답은 고치지 않는다


@pytest.mark.parametrize(
    ("decision", "corrected"),
    [
        ("SHOWN", "NO_SUCH_ANSWER"),  # 그 질문에 없는 보기
        ("SHOWN", "OUTSOURCED"),  # 들은 답과 같은 값(고칠 것이 없음)
        ("HIDDEN", "IN_HOUSE"),  # 올리지 않으면서 고칠 수는 없다
    ],
)
def test_wrong_correction_is_400_and_nothing_is_saved(records_env, decision, corrected):
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    response = decide(client, opp_id, one(OUTSOURCED, decision, correctedAnswerId=corrected))
    assert response.status_code == 400, response.text
    assert [field["path"] for field in response.json()["error"]["fields"]] == [
        "decisions[0].correctedAnswerId"
    ]
    assert saved_rows() == []
    assert fact_of(client, opp_id)["decision"] is None


@pytest.mark.parametrize("undo", [{}, {"correctedAnswerId": None}])
def test_correction_is_undone_by_showing_again_without_it(records_env, undo):
    """Given 고쳐 올린 답 / When 고친 값 없이 올림을 다시 저장
    / Then 들은 답으로 돌아가고 행은 2줄이다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    decided(client, opp_id, one(OUTSOURCED, correctedAnswerId="IN_HOUSE"))
    (fact,) = decided(client, opp_id, one(OUTSOURCED, **undo))
    assert (fact["answerId"], fact["corrected"], fact["decision"]) == ("OUTSOURCED", False, "SHOWN")
    assert saved_rows() == [
        ("PLATING_NOW", "OUTSOURCED", "SHOWN", "IN_HOUSE"),
        ("PLATING_NOW", "OUTSOURCED", "SHOWN", None),
    ]


def test_hiding_a_corrected_answer_drops_the_correction(records_env):
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    decided(client, opp_id, one(OUTSOURCED, correctedAnswerId="UNKNOWN"))
    (fact,) = decided(client, opp_id, one(OUTSOURCED, "HIDDEN"))
    assert (fact["answerId"], fact["corrected"], fact["decision"]) == (
        "OUTSOURCED",
        False,
        "HIDDEN",
    )


def test_new_different_answer_drops_the_correction_and_the_decision(records_env):
    """Given '외주 처리'를 '모름'으로 고쳐 올림 / When 새 통화에서 '자체 처리'가 저장됨
    / Then 고친 값도 결정도 사라져 결정 전이고, 옛 들은 답으로 다시 고치려 하면 409다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED], attemptedAt="2026-10-20"))
    decided(client, opp_id, one(OUTSOURCED, correctedAnswerId="UNKNOWN"))
    save(client, opp_id, contact(answers=[IN_HOUSE], attemptedAt="2026-10-23"))
    fact = fact_of(client, opp_id)
    assert (fact["answerId"], fact["heardAnswerId"], fact["corrected"]) == (
        "IN_HOUSE",
        "IN_HOUSE",
        False,
    )
    assert (fact["decision"], fact["decidedAt"], fact["decidedBy"]) == (None, None, None)
    stale = decide(client, opp_id, one(OUTSOURCED, correctedAnswerId="UNKNOWN"))
    assert stale.status_code == 409
    # 새 들은 답으로는 다시 정하고 고칠 수 있다.
    (again,) = decided(client, opp_id, one(IN_HOUSE, correctedAnswerId="OUTSOURCED"))
    assert (again["answerId"], again["heardAnswerId"], again["corrected"]) == (
        "OUTSOURCED",
        "IN_HOUSE",
        True,
    )


# ---------------------------------------------------------------------------
# 질문 파일이 바뀐 뒤


def _use_questions(monkeypatch, change):
    """서버가 읽는 질문 파일을 고친 사본으로 바꾼다(파일은 건드리지 않는다)."""
    file = load_sales_questions(QUESTIONS_FILE)
    changed = file.model_copy(update={"questions": change(file.questions)})
    monkeypatch.setattr(records_route, "load_sales_questions", lambda _setting: changed)


def _without_option(question_id, answer_id):
    def change(items):
        return [
            item.model_copy(
                update={"answers": [option for option in item.answers if option.id != answer_id]}
            )
            if item.id == question_id
            else item
            for item in items
        ]

    return change


def test_removed_question_or_answer_is_not_listed(records_env, monkeypatch):
    """Given 올린 답 / When 질문 파일에서 그 보기(또는 질문)가 사라짐 / Then 목록에 싣지 않는다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED, ("INTEREST", "HIGH")]))
    decided(client, opp_id, one(OUTSOURCED), one(("INTEREST", "HIGH")))
    _use_questions(monkeypatch, _without_option("INTEREST", "HIGH"))
    assert [item["questionId"] for item in facts_of(client, opp_id)] == ["PLATING_NOW"]
    _use_questions(monkeypatch, lambda items: [item for item in items if item.id != "INTEREST"])
    assert [item["questionId"] for item in facts_of(client, opp_id)] == ["PLATING_NOW"]


def test_removed_corrected_option_goes_back_to_undecided(records_env, monkeypatch):
    """Given '외주 처리'를 '모름'으로 고쳐 올림 / When 질문 파일에서 '모름' 보기가 사라짐
    / Then 그 줄은 들은 답 '외주 처리'의 결정 전으로 돌아가 다시 확인받는다."""
    client, opp_id = records_env
    save(client, opp_id, contact(answers=[OUTSOURCED]))
    decided(client, opp_id, one(OUTSOURCED, correctedAnswerId="UNKNOWN"))
    _use_questions(monkeypatch, _without_option("PLATING_NOW", "UNKNOWN"))
    fact = fact_of(client, opp_id)
    assert (fact["answerId"], fact["answer"], fact["corrected"]) == (
        "OUTSOURCED",
        "외주 처리",
        False,
    )
    assert (fact["decision"], fact["decidedAt"], fact["decidedBy"]) == (None, None, None)


# ---------------------------------------------------------------------------
# 이전 파일(rec_022)


def _tables(db: Path) -> set[str]:
    with sqlite3.connect(db) as con:
        return {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def _columns(db: Path, table: str) -> set[str]:
    with sqlite3.connect(db) as con:
        return {row[1] for row in con.execute(f"PRAGMA table_info({table})")}


def test_migration_adds_the_table_and_can_be_undone_and_redone(tmp_path: Path) -> None:
    """Given 결정 표가 없는 옛 DB(rec_021) / When 최신으로 올림 → 되돌림 → 다시 올림
    / Then 표가 생겼다 없어졌다 다시 생기고, 다른 표는 그대로다."""
    db = tmp_path / "old.db"
    command.upgrade(alembic_config(db), BEFORE)
    before = _tables(db)
    assert "rec_learned_fact" not in before
    assert upgrade_to_head(db) == [HEAD]
    assert _tables(db) == before | {"rec_learned_fact"} | LATER_TABLES
    assert _columns(db, "rec_learned_fact") == {
        "fact_id",
        "opp_id",
        "question_id",
        "answer_id",
        "decision",
        "corrected_answer_id",
        "staff_key",
        "created_at",
        "created_by",
        "session_ref",
        "dataset_kind",
        "is_virtual",
    }
    assert downgrade(db, BEFORE) == [BEFORE]
    assert _tables(db) == before
    assert upgrade_to_head(db) == [HEAD]
    assert upgrade_to_head(db) == [HEAD]  # 다시 올려도 그대로
    assert current_revisions(db) == [HEAD]
    assert _tables(db) == before | {"rec_learned_fact"} | LATER_TABLES
