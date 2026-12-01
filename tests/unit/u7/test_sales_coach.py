"""#742: 영업 코치(메모 [보내기] → 꼬리 질문 채우기·빠진 필수 질문·피드백). 외부 AI는 가짜 응답이다.

실제 임시 DB·실제 API로 본다. 실제 AI는 부르지 않는다(가짜 어댑터가 받은 글을 붙잡아 무엇이
나갔는지 본다). 가상 사례만 쓴다(거산 실제 사양 아님). 메모의 사람 이름·전화는 모두 지어낸 것이다.
"""

import json
from dataclasses import replace
from datetime import timedelta

import pytest
from sqlalchemy import select

from geosan.api.coach import build_coach, check_coaching, missing_required, step_after
from geosan.config.sales_questions import SalesQuestions, check_sales_questions_file
from geosan.evidence.assistant_llm import CoachReading
from geosan.evidence.transfer import KST
from geosan.opportunity.models import Customer, Opportunity
from geosan.records.models import Note, OutcomeAnswer
from geosan.rules.codes import SalesStep
from geosan.storage.base import utcnow
from geosan.storage.session import session_scope
from tests.conftest import EXAMPLES_DIR
from tests.unit.u7 import test_sales_assistant as support
from tests.unit.u7.test_peers import note

dashboard_env = support.dashboard_env
assistant_env = support.assistant_env
record = support.record
STAFF = support.STAFF

# 이전 접촉(10/21): 이름이 직함과 함께 나와 회사 단위로 알아 둔다. 이번 메모에는 성만 나온다.
FIRST_MEMO = "생산관리팀 김철수 과장 통화. 아연도금 외주 주고있다고"
OLD_NOTE = "홍길동 대리가 납기 걱정을 함 010-0000-0000"
MEMO = "김철수 과장 통화. 소개서 받아봤다고 함. 견적 요청함. 금요일에 다시 전화"
PLANTED = ("김철수", "철수", "홍길동", "010-0000-0000", "park-lee")
# #985(PM 결정 2026-11-29) 접촉마다 묻는 상대 반응 질문 셋(질문 파일 맨 앞).
REACTION = "REACTION"
REACTION_GOOD = "REACTION_GOOD"
REACTION_BAD = "REACTION_BAD"
# 상대 반응이 적힌 가상 메모(사람 이름·연락처 없음).
REACTION_MEMO = "품질 인증은 좋게 봤다고 함. 납기는 어렵다는 반응. 지난 불량 클레임 얘기도 나옴"


def day(offset):
    """한국 날짜 기준 오늘 + offset일.

    #931: 시험이 도는 순간에 부른다(파일을 읽을 때 정해 두지 않는다).
    """
    return (utcnow().astimezone(KST).date() + timedelta(days=offset)).isoformat()


def reading(
    answers=(),
    action=None,
    date=None,
    feedback=(),
    summary="견적 요청을 받음",
    next_call=(),
    similar=(),
    note=None,
):
    return json.dumps(
        {
            "answers": [
                {"questionId": qid, "answerIds": list(ids), "quote": quote}
                for qid, ids, quote in answers
            ],
            # #1004 note: 그 일정의 내용 한 문장(없으면 null). 정해진 모양에서 필수 칸이다.
            "nextSchedule": {"actionId": action, "date": date, "note": note},
            "feedback": list(feedback),
            "nextCall": list(next_call),
            "summary": summary,
            # #915 비슷한 성사 사례에서 온 제안: (사례 번호, 글).
            "similarAdvice": [{"caseRef": ref, "text": text} for ref, text in similar],
        },
        ensure_ascii=False,
    )


def coach(client, opp_id, memo=MEMO, headers=STAFF, **extra):
    return client.post(
        f"/api/v1/opportunities/{opp_id}/assistant/coach",
        json={"memo": memo, "method": "CALL", **extra},
        headers=headers,
    )


def seed_first_contact(client, opp_id):
    """10/21 통화: 담당 부서와 연결, 외주를 준다(→ 수요 확인). 따로 적은 메모 하나."""
    record(
        client,
        opp_id,
        {
            "status": "IN_PROGRESS",
            "method": "CALL",
            "result": "REACHED",
            "attemptedAt": "2026-10-21",
            "memo": FIRST_MEMO,
            "answers": [
                {"questionId": "WHO_TALKED", "answerId": "RIGHT_PERSON"},
                {"questionId": "PLATING_NOW", "answerId": "OUTSOURCED"},
            ],
        },
    )
    note(client, opp_id, OLD_NOTE)


def full_reading():
    """코치 가짜 답 한 벌. #931: 날짜(3일 뒤)가 들어가므로 부를 때마다 새로 만든다.

    예전에는 파일을 읽을 때 한 번 만들어 두어, CI가 한국 시각 자정을 넘겨 돌면 서버의 "오늘"과
    하루가 어긋났다.
    """
    return reading(
        answers=[
            ("QUOTE_REQUEST", ["QUOTE"], "견적 요청함"),
            ("NEXT_ACTION", ["RECONTACT"], "금요일에 다시 전화"),
            # 버릴 것: 사람이 고르는 질문, 없는 질문, 하나만 고르는 질문에 둘,
            # 보기 밖, 이전과 같은 답
            ("INTEREST", ["HIGH"], "견적 요청함"),
            ("NO_SUCH_QUESTION", ["X"], "견적 요청함"),
            ("REPLY", ["CAME", "NOT_YET"], "소개서 받아봤다고 함"),
            ("SENT_ITEM", ["FAX"], "소개서 받아봤다고 함"),
            ("PLATING_NOW", ["OUTSOURCED"], "소개서 받아봤다고 함"),
            # 근거 구절이 메모에 없는 답도 버린다.
            ("VISIT_OR_SAMPLE", ["SAMPLE"], "샘플 10개 보내 달라고 함"),
            # 사람이 확정하는 질문은 제안으로만 온다.
            ("CONFIRM_PROCESS", ["ZINC_PLATING"], "견적 요청함"),
        ],
        action="RECONTACT",
        date=day(3),
        feedback=[
            "10/21 메모의 납기 걱정에 아직 답을 못 줬어요.",
            "단가를 10% 낮춰 제안해 보세요.",
            "[이름] 과장에게 010-1234-5678로 다시 걸어 보세요.",
            "납기를 다음 주로 확정해 드리세요.",
        ],
        # #750: 다음 통화에 물어볼 것. 연락처·금액이 든 줄은 버리고 3줄까지만 받는다.
        next_call=[
            "견적에 넣을 수량과 도금 두께를 물어보세요.",
            "김철수 과장에게 010-1234-5678로 확인하세요.",
            "단가를 10% 낮춰 드릴 수 있다고 말하세요.",
            "소개서에서 궁금한 공정이 있는지 물어보세요.",
            "방문 날짜를 정할 수 있는지 물어보세요.",
            "샘플이 필요한지 물어보세요.",
        ],
        summary="김철수 과장이 견적을 요청함",
    )


@pytest.fixture
def coach_env(assistant_env):
    client, opp_ids, fake = assistant_env
    seed_first_contact(client, opp_ids[0])
    fake.answer = full_reading()
    return client, opp_ids, fake


# ---------------------------------------------------------------------------
# 보내는 글: 지운 사본과 정해진 기록만
# ---------------------------------------------------------------------------


def test_only_scrubbed_memo_and_company_record_go_out(coach_env):
    """Given 이름·전화가 든 이전 기록 / When 코치 / Then 지운 사본과 정해진 기록만 나간다."""
    client, opp_ids, fake = coach_env
    counts = support.row_counts()
    response = coach(client, opp_ids[0])
    assert response.status_code == 200, response.text
    (payload,) = fake.payloads
    sent = fake.sent
    assert payload["input"].startswith("[이번 메모]\n[이름] 과장 통화. 소개서 받아봤다고 함.")
    for planted in PLANTED:
        assert planted not in sent, planted
    # 이 회사의 기록: 이전 꼬리 질문 답(날짜·질문·보기 이름), 이전 메모(지운 사본), 지금 세부 단계.
    assert "[이 회사의 지금 값]" in sent
    assert "10/21 · 지금 도금은 어떻게 하나요? = 외주 처리" in sent
    assert "10/21: 생산관리팀 [이름] 과장 통화." in sent
    assert "납기 걱정을 함 [연락처 제거]" in sent
    assert "지금 세부 단계: 수요 확인(DEMAND_CONFIRMED)" in sent
    # 주소·대표번호는 싣지 않는다.
    with session_scope() as session:
        customer = session.get(Customer, session.get(Opportunity, opp_ids[0]).customer_id)
        address, phone = customer.address, customer.main_phone
    for value in (address, phone):
        if value:
            assert value not in payload["input"]
    # 사람이 고르는 질문은 지시문 질문 목록에 없다. 정해진 모양으로만 받는다.
    assert "- QUOTE_REQUEST | 자료나 견적 요청이 있었나요?" in payload["instructions"]
    assert "- INTEREST |" not in payload["instructions"]
    assert "- SWITCH_INTENT |" not in payload["instructions"]
    assert "선택지에 UNKNOWN(미확인)이 있는 경우에만" in payload["instructions"]
    assert "답을 못 줬어요" not in payload["instructions"]
    assert payload["text"]["format"]["name"] == "sales_coach_reading"
    assert payload["store"] is False
    # 읽기 전용: 전송 기록(SALES_COACH) 1행만 늘고 기록은 그대로다.
    assert support.logs()[-1] == (opp_ids[0], "SALES_COACH", "ALLOWED", 1)
    assert support.row_counts() == counts


def test_answer_is_checked_and_missing_required_is_computed_by_rule(coach_env):
    """Given 보기 밖·여러 개·사람 질문이 섞인 답 / When 코치 / Then 맞는 것만, 필수는 규칙."""
    client, opp_ids, _fake = coach_env
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["answers"] == [
        {
            "questionId": "QUOTE_REQUEST",
            "answerIds": ["QUOTE"],
            "quote": "견적 요청함",
            "fill": "AI",
        },
        {
            "questionId": "NEXT_ACTION",
            "answerIds": ["RECONTACT"],
            "quote": "금요일에 다시 전화",
            "fill": "AI",
        },
        {
            "questionId": "CONFIRM_PROCESS",
            "answerIds": ["ZINC_PLATING"],
            "quote": "견적 요청함",
            "fill": "SUGGEST",
        },
    ]
    assert data["nextSchedule"] == {"actionId": "RECONTACT", "date": day(3), "note": None}
    # 수요 확인 → 자료·견적. 빠진 필수 질문은 통화 전 단계(수요 확인)와 접촉마다 묻는 것만이다
    # (바뀜 #742 PM 결정: 이번 메모로 넘어간 단계의 "답이 왔나"·"방문·샘플"은 묻지 않는다).
    # (바뀜 #985 PM 결정 2026-11-29: 접촉마다 묻는 "상대 반응"이 생겼다. 이 메모에는 반응이 없어
    # AI가 채우지 않았으므로 질문 파일 순서대로 맨 앞에 온다.)
    assert (data["stepBefore"], data["stepAfter"]) == ("DEMAND_CONFIRMED", "MATERIAL_QUOTE")
    assert data["missingRequired"] == ["REACTION", "SWITCH_INTENT"]
    assert data["aiGenerated"] is True
    assert data["removedNames"] == 1


def test_feedback_with_money_discount_delivery_promise_or_contact_is_dropped(coach_env):
    """Given 금액·할인·납기 확정·연락처가 든 피드백 / When 코치 / Then 그 줄은 버린다."""
    client, opp_ids, _fake = coach_env
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["feedback"] == ["10/21 메모의 납기 걱정에 아직 답을 못 줬어요."]
    assert data["summary"] == "[이름] 과장이 견적을 요청함"


def test_next_call_lines_come_in_the_same_call_and_are_checked(coach_env):
    """Given 연락처·금액이 섞인 다음 통화 줄 6개 / When 코치 한 번 / Then 걸러 3줄까지, 호출 1번."""
    client, opp_ids, fake = coach_env
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["nextCall"] == [
        "견적에 넣을 수량과 도금 두께를 물어보세요.",
        "소개서에서 궁금한 공정이 있는지 물어보세요.",
        "방문 날짜를 정할 수 있는지 물어보세요.",
    ]
    assert len(fake.payloads) == 1
    assert "[다음 통화] nextCall" in fake.payloads[0]["instructions"]
    # 정해진 모양에 nextCall이 들어 있다(엄격 모드는 모든 칸이 필수).
    schema = fake.payloads[0]["text"]["format"]["schema"]
    assert "nextCall" in schema["required"]


def test_switch_off_sends_nothing(coach_env):
    """Given 영업 기록 스위치 꺼짐 / When 코치 / Then 422, 외부 AI 호출 0, 거부 기록만."""
    client, opp_ids, fake = coach_env
    support.use_external_ai(salesRecordsEnabled=False)
    response = coach(client, opp_ids[0])
    assert response.status_code == 422, response.text
    assert response.json()["error"]["kind"] == "SALES_RECORDS_DISABLED"
    assert fake.payloads == []
    assert support.logs()[-1] == (opp_ids[0], "SALES_COACH", "REJECTED", 0)


def test_daily_limit_is_counted_apart_from_the_assistant(coach_env):
    """Given 코치 한도 1·비서 한도 1 / When 코치 두 번·비서 한 번 / Then 코치만 막힌다."""
    client, opp_ids, fake = coach_env
    support.change_assistant(coachDailyLimit=1, dailyQuestionLimit=1)
    assert coach(client, opp_ids[0]).status_code == 200
    blocked = coach(client, opp_ids[1])
    assert blocked.status_code == 503, blocked.text
    assert blocked.json()["error"]["kind"] == "COACH_LIMIT"
    assert len(fake.payloads) == 1
    # 영업 비서(질문)는 코치 호출을 세지 않으므로 오늘 첫 질문이 나간다.
    fake.answer = "가상 답입니다."
    assert support.ask(client).status_code == 200
    assert len(fake.payloads) == 2


@pytest.mark.parametrize(
    ("make_body", "field"),
    [
        (lambda: {"memo": "   "}, "memo"),
        (lambda: {"memo": "가" * 101}, "memo"),
        # #931: "내일"은 시험이 도는 순간에 계산한다(목록을 만들 때 정하면 자정을 넘겨 오늘이 된다).
        (lambda: {"attemptedAt": day(1)}, "attemptedAt"),
    ],
)
def test_bad_memo_or_future_date_is_rejected_before_sending(coach_env, make_body, field):
    """Given 빈 메모·너무 긴 메모·앞으로의 날짜 / When 코치 / Then 400, 나간 것 없음."""
    client, opp_ids, fake = coach_env
    response = coach(client, opp_ids[0], **make_body())
    assert response.status_code == 400, response.text
    assert [item["path"] for item in response.json()["error"]["fields"]] == [field]
    assert fake.payloads == []


@pytest.mark.parametrize("headers", [{}, support.VIEWER])
def test_viewer_and_missing_staff_key_are_forbidden(coach_env, headers):
    client, opp_ids, fake = coach_env
    assert coach(client, opp_ids[0], headers=headers).status_code == 403
    assert fake.payloads == []


def test_bad_shape_is_a_failure_not_an_empty_result(coach_env):
    """Given 모양이 맞지 않는 AI 답 / When 코치 / Then 503 LLM_FAILED(빈 결과로 넘기지 않는다)."""
    client, opp_ids, fake = coach_env
    fake.answer = '{"answers": "없음"}'
    response = coach(client, opp_ids[0])
    assert response.status_code == 503
    assert response.json()["error"]["kind"] == "LLM_FAILED"


def test_who_first_default_and_closing_without_end_are_dropped(coach_env):
    """Given 기본 보기 "우리가"·"끝" 없는 마무리 답 / When 코치 / Then 둘 다 버린다."""
    client, opp_ids, fake = coach_env
    fake.answer = reading(
        answers=[
            ("WHO_FIRST", ["OURS"], "[이름] 과장 통화"),
            ("CLOSE_RESULT", ["LOST"], "견적 요청함"),
        ]
    )
    assert coach(client, opp_ids[0]).json()["data"]["answers"] == []
    fake.answer = reading(answers=[("WHO_FIRST", ["THEIRS"], "[이름] 과장 통화")])
    assert [item["answerIds"] for item in coach(client, opp_ids[0]).json()["data"]["answers"]] == [
        ["THEIRS"]
    ]


def test_schedule_without_next_action_answer_fills_it_and_past_date_is_dropped(coach_env):
    """Given 일정만 있고 할 일 답이 없음·지난 날짜 / When 코치 / Then 할 일만 채운다."""
    client, opp_ids, fake = coach_env
    fake.answer = reading(action="SEND_MATERIAL", date=day(-1))
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["nextSchedule"] == {"actionId": "SEND_MATERIAL", "date": None, "note": None}
    assert data["answers"] == [
        {"questionId": "NEXT_ACTION", "answerIds": ["SEND_MATERIAL"], "quote": "", "fill": "AI"}
    ]
    # 할 일과 답이 다르면 날짜를 버린다. 끝(END)은 일정이 아니다.
    fake.answer = reading(
        answers=[("NEXT_ACTION", ["QUOTE"], "견적 요청함")], action="VISIT", date=day(2)
    )
    assert coach(client, opp_ids[0]).json()["data"]["nextSchedule"] == {
        "actionId": "QUOTE",
        "date": None,
        "note": None,
    }
    fake.answer = reading(action="END", date=day(2))
    assert coach(client, opp_ids[0]).json()["data"]["nextSchedule"] is None


# ---------------------------------------------------------------------------
# #1004(PM 결정 2026-11-29): 다음 일정과 함께 일정 내용으로 쓸 짧은 문장을 준다
# ---------------------------------------------------------------------------

VISIT_MEMO = "샘플 도금 결과 나옴. 금요일에 샘플 결과 설명하러 방문"
VISIT_NOTE = "샘플 결과 설명하러 방문"


def schedule_of(client, opp_id, fake, **reading_values):
    """가짜 AI 답을 정해 두고 코치를 한 번 불러 응답의 nextSchedule만 돌려준다."""
    fake.answer = reading(**reading_values)
    response = coach(client, opp_id, memo=VISIT_MEMO)
    assert response.status_code == 200, response.text
    return response.json()["data"]["nextSchedule"]


def schedule_note_limit(client):
    """일정 내용 글자 상한 = 화면의 일정 내용 칸이 쓰는 설정 값(records.noteMaxLength)."""
    return client.get("/api/v1/config/ui").json()["data"]["records"]["noteMaxLength"]


def test_schedule_note_comes_with_the_schedule_in_the_same_call(coach_env):
    """Given 메모에 방문해서 할 일이 적힘 / When 코치 한 번 / Then 일정과 함께 그 내용이 온다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(client, opp_ids[0], fake, action="VISIT", date=day(3), note=VISIT_NOTE)
    assert schedule == {"actionId": "VISIT", "date": day(3), "note": VISIT_NOTE}
    # 외부 AI는 한 번만 불리고, 지시문과 정해진 모양에 일정 내용이 들어 있다.
    # 엄격 모드라 모든 칸이 필수다.
    (payload,) = fake.payloads
    assert "nextSchedule.note" in payload["instructions"]
    shape = payload["text"]["format"]["schema"]["$defs"]["CoachSchedule"]
    assert shape["required"] == ["actionId", "date", "note"]
    assert support.logs()[-1] == (opp_ids[0], "SALES_COACH", "ALLOWED", 1)


def test_schedule_note_is_given_even_when_the_schedule_has_no_date(coach_env):
    """Given 날짜 없이 할 일만 있는 일정 / When 코치 / Then 일정 내용은 그대로 온다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(
        client, opp_ids[0], fake, action="SEND_MATERIAL", date=None, note="시험 성적서 보내기"
    )
    assert schedule == {"actionId": "SEND_MATERIAL", "date": None, "note": "시험 성적서 보내기"}
    # 지난 날짜는 날짜만 버린다(기존 규칙). 할 일이 남으므로 일정 내용도 남는다.
    schedule = schedule_of(client, opp_ids[0], fake, action="VISIT", date=day(-1), note=VISIT_NOTE)
    assert schedule == {"actionId": "VISIT", "date": None, "note": VISIT_NOTE}


@pytest.mark.parametrize("empty", [None, "", "   ", "\n"])
def test_empty_schedule_note_is_null_and_the_schedule_stays(coach_env, empty):
    """Given 일정 내용이 없거나 빈 글 / When 코치 / Then 내용만 null이고 일정은 남는다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(client, opp_ids[0], fake, action="VISIT", date=day(3), note=empty)
    assert schedule == {"actionId": "VISIT", "date": day(3), "note": None}


def test_schedule_note_line_breaks_and_spaces_become_one_line(coach_env):
    """Given 줄바꿈·겹친 빈칸이 든 일정 내용 / When 코치 / Then 한 줄로 온다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(
        client, opp_ids[0], fake, action="VISIT", date=day(3), note="  샘플 결과\n설명하러   방문 "
    )
    assert schedule["note"] == VISIT_NOTE


def test_schedule_note_over_the_limit_is_null_not_cut(coach_env):
    """Given 상한을 넘는 일정 내용 / When 코치 / Then 자르지 않고 null, 일정은 남는다."""
    client, opp_ids, fake = coach_env
    limit = schedule_note_limit(client)
    schedule = schedule_of(client, opp_ids[0], fake, action="VISIT", date=day(3), note="가" * limit)
    assert schedule == {"actionId": "VISIT", "date": day(3), "note": "가" * limit}
    schedule = schedule_of(
        client, opp_ids[0], fake, action="VISIT", date=day(3), note="가" * (limit + 1)
    )
    assert schedule == {"actionId": "VISIT", "date": day(3), "note": None}


def test_person_name_in_schedule_note_is_scrubbed(coach_env):
    """Given 사람 이름이 든 일정 내용 / When 코치 / Then 이름은 지운 자리로 바뀌어 온다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(
        client, opp_ids[0], fake, action="VISIT", date=day(3), note="김철수 과장에게 샘플 결과 설명"
    )
    assert schedule["note"] == "[이름] 과장에게 샘플 결과 설명"


@pytest.mark.parametrize(
    "bad",
    [
        # 전화·이메일이 든 글(저장 창구가 일정 내용의 연락처를 400으로 막는다). 지어낸 값이다.
        "010-0000-0000으로 샘플 결과 알려 주기",
        "sample@example.com으로 시험 성적서 보내기",
        # 지운 자리표시만 남는 글.
        "[이름]",
        "[이름] · [연락처 제거]",
        # 금액·할인이 든 글(피드백 줄과 같은 검사).
        "견적 500만원 설명하러 방문",
        "단가 할인 조건 설명하러 방문",
    ],
)
def test_schedule_note_with_contact_placeholder_only_or_money_is_null(coach_env, bad):
    """Given 연락처·자리표시뿐·금액이 든 일정 내용 / When 코치 / Then 내용만 null, 일정은 남는다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(client, opp_ids[0], fake, action="VISIT", date=day(3), note=bad)
    assert schedule == {"actionId": "VISIT", "date": day(3), "note": None}


def test_schedule_note_is_dropped_with_a_dropped_or_replaced_schedule(coach_env):
    """Given 버려지는 일정·답 쪽 할 일로 바뀐 일정 / When 코치 / Then 일정 내용도 없다."""
    client, opp_ids, fake = coach_env
    # 끝(END)·보기 밖 할 일은 일정이 아니다: 일정 자체가 없으니 내용도 없다.
    for action in ("END", "NO_SUCH_ACTION"):
        assert (
            schedule_of(client, opp_ids[0], fake, action=action, date=day(2), note=VISIT_NOTE)
            is None
        )
    # AI가 읽은 할 일(방문)이 "다음 할 일" 답(견적)과 다르면 답 쪽 할 일만 남는다.
    # 그 글은 버린 할 일(방문)의 내용이라 싣지 않는다.
    schedule = schedule_of(
        client,
        opp_ids[0],
        fake,
        answers=[("NEXT_ACTION", ["QUOTE"], "샘플 결과 설명하러 방문")],
        action="VISIT",
        date=day(2),
        note=VISIT_NOTE,
    )
    assert schedule == {"actionId": "QUOTE", "date": None, "note": None}


def test_given_schedule_note_is_accepted_by_the_save_endpoint(coach_env):
    """Given 코치가 준 일정 내용 / When 그대로 일정 내용으로 저장 / Then 저장되고 상세에 보인다."""
    client, opp_ids, fake = coach_env
    schedule = schedule_of(
        client, opp_ids[0], fake, action="VISIT", date=day(3), note="김철수 과장에게 샘플 결과 설명"
    )
    record(
        client,
        opp_ids[0],
        {
            "status": "IN_PROGRESS",
            "method": "CALL",
            "result": "REACHED",
            "memo": "샘플 결과 나옴",
            "nextScheduleAt": schedule["date"],
            "nextScheduleNote": schedule["note"],
        },
    )
    outcome = client.get(f"/api/v1/opportunities/{opp_ids[0]}").json()["data"]["records"]["outcome"]
    assert (outcome["nextScheduleAt"], outcome["nextScheduleNote"]) == (
        day(3),
        "[이름] 과장에게 샘플 결과 설명",
    )


def test_schedule_note_is_checked_again_with_the_save_endpoint_contact_check(
    coach_env, monkeypatch
):
    """Given 지우기가 전화번호를 놓침 / When 답 검증 / Then 저장 창구와 같은 검사에 걸려 null.

    저장 창구(/outcomes)는 일정 내용의 연락처를 400으로 막는다. 코치가 준 글을 화면이 그대로
    저장해도 실패하지 않게, 지우기와 따로 같은 검사를 한 번 더 한다. 번호는 지어낸 것이다.
    """
    client, opp_ids, fake = coach_env
    monkeypatch.setattr("geosan.api.coach.scrub_contacts", lambda text: (text, 0))
    schedule = schedule_of(
        client, opp_ids[0], fake, action="VISIT", date=day(3), note="010-0000-0000으로 결과 설명"
    )
    assert schedule == {"actionId": "VISIT", "date": day(3), "note": None}


def test_schedule_note_is_not_given_when_the_limit_is_unknown(coach_env):
    """Given 상한을 모르는 준비 값 / When 답 검증 / Then 일정 내용은 주지 않는다.

    상한 숫자를 코드에서 지어내지 않는다(규칙 ⑩).
    """
    _client, opp_ids, _fake = coach_env
    answer = CoachReading.model_validate_json(reading(action="VISIT", date=day(3), note=VISIT_NOTE))
    with session_scope() as session:
        today = utcnow().astimezone(KST).date()
        plan = build_coach(session, opp_ids[0], VISIT_MEMO, today, prior_limit=5)
    assert check_coaching(plan, answer).schedule_note == VISIT_NOTE
    checked = check_coaching(replace(plan, schedule_note_max=None), answer)
    assert checked.next_schedule == ("VISIT", today + timedelta(days=3))
    assert checked.schedule_note is None


# ---------------------------------------------------------------------------
# #985(PM 결정 2026-11-29): 접촉마다 상대 반응을 꼭 묻는다
# ---------------------------------------------------------------------------


def reaction_answers(data):
    """코치 답 가운데 상대 반응 질문 셋의 (질문, 고른 보기, 채운 방식)."""
    return [
        (item["questionId"], item["answerIds"], item["fill"])
        for item in data["answers"]
        if item["questionId"].startswith(REACTION)
    ]


def test_memo_without_reaction_asks_it_first_even_under_the_limit(coach_env):
    """Given 상한 3·반응이 안 적힌 메모라 AI가 아무 답도 못 채움 / When 코치
    / Then 빠진 필수 질문 맨 앞이 상대 반응이고, 상한에 밀리는 것은 맨 뒤의 "다음 할 일"이다."""
    client, opp_ids, fake = coach_env
    support.change_assistant(coachMaxRequiredQuestions=3)
    fake.answer = reading()
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["answers"] == []
    # 상한이 없으면 상대 반응 · 외주처 바꿀 생각 · 자료·견적 요청 · 다음 할 일 넷이다.
    assert data["missingRequired"] == [REACTION, "SWITCH_INTENT", "QUOTE_REQUEST"]
    # AI가 읽는 질문 목록에 세 질문과 꼬리 조건이 실린다(반응을 읽을 수 있게).
    catalog = fake.payloads[-1]["instructions"]
    assert (
        "- REACTION | 상대 반응은 어땠나요? | 모든 단계 | "
        "보기: POSITIVE=긍정적; NEUTRAL=보통; NEGATIVE=부정적"
    ) in catalog
    assert (
        "- REACTION_GOOD | 긍정 평가 요인은 무엇인가요? | 모든 단계 | 조건: REACTION=POSITIVE | "
        "보기: PROCESS_FIT=공정·기술; QUALITY_CERT=품질·인증;"
    ) in catalog
    assert (
        "- REACTION_BAD | 부정 평가 요인은 무엇인가요? | 모든 단계 | 조건: REACTION=NEGATIVE | "
        "보기: PRICE=가격;"
    ) in catalog
    assert "CLAIM=클레임(불량·납기)" in catalog


@pytest.mark.parametrize(
    ("answer_id", "quote", "expected"),
    [
        # 긍정적 → "좋게 본 부분"을 묻는다
        (
            "POSITIVE",
            "품질 인증은 좋게 봤다고 함",
            [REACTION_GOOD, "SWITCH_INTENT", "QUOTE_REQUEST", "NEXT_ACTION"],
        ),
        # 부정적 → "걸린 부분"을 묻는다
        (
            "NEGATIVE",
            "납기는 어렵다는 반응",
            [REACTION_BAD, "SWITCH_INTENT", "QUOTE_REQUEST", "NEXT_ACTION"],
        ),
        # 보통 → 꼬리 질문은 둘 다 묻지 않는다
        ("NEUTRAL", "납기는 어렵다는 반응", ["SWITCH_INTENT", "QUOTE_REQUEST", "NEXT_ACTION"]),
    ],
)
def test_reaction_filled_by_ai_asks_only_the_matching_tail(coach_env, answer_id, quote, expected):
    """Given AI가 메모에서 상대 반응만 읽음 / When 코치
    / Then 상대 반응은 AI가 채운 답으로 오고 빠진 목록에서 빠지며, 그 답에 맞는 꼬리만 묻는다."""
    client, opp_ids, fake = coach_env
    support.change_assistant(coachMaxRequiredQuestions=10)
    fake.answer = reading(answers=[(REACTION, [answer_id], quote)])
    data = coach(client, opp_ids[0], memo=REACTION_MEMO).json()["data"]
    assert reaction_answers(data) == [(REACTION, [answer_id], "AI")]
    assert data["missingRequired"] == expected
    # 상대 반응 답은 세부 단계를 옮기지 않는다.
    assert (data["stepBefore"], data["stepAfter"]) == ("DEMAND_CONFIRMED", "DEMAND_CONFIRMED")


@pytest.mark.parametrize(
    ("tail", "tail_answer", "reaction", "quote"),
    [
        (REACTION_GOOD, "QUALITY_CERT", "POSITIVE", "품질 인증은 좋게 봤다고 함"),
        (REACTION_BAD, "CLAIM", "NEGATIVE", "지난 불량 클레임 얘기도 나옴"),
    ],
)
def test_reaction_and_its_tail_filled_by_ai_are_not_asked(
    coach_env, tail, tail_answer, reaction, quote
):
    """Given AI가 상대 반응과 그 부분(좋게 본·걸린)을 다 읽음 / When 코치
    / Then 둘 다 AI가 채운 답으로 오고 빠진 필수 질문에는 둘 다 없다."""
    client, opp_ids, fake = coach_env
    support.change_assistant(coachMaxRequiredQuestions=10)
    fake.answer = reading(answers=[(REACTION, [reaction], quote), (tail, [tail_answer], quote)])
    data = coach(client, opp_ids[0], memo=REACTION_MEMO).json()["data"]
    assert reaction_answers(data) == [(REACTION, [reaction], "AI"), (tail, [tail_answer], "AI")]
    assert data["missingRequired"] == ["SWITCH_INTENT", "QUOTE_REQUEST", "NEXT_ACTION"]


def test_reaction_tail_that_does_not_match_the_reaction_is_dropped(coach_env):
    """Given AI가 앞 답 없이 꼬리만, 또는 반응과 맞지 않는 꼬리를 줌 / When 코치
    / Then 그 꼬리 답은 버리고(조건 불일치), 맞는 질문을 빠진 것으로 묻는다."""
    client, opp_ids, fake = coach_env
    support.change_assistant(coachMaxRequiredQuestions=10)
    rest = ["SWITCH_INTENT", "QUOTE_REQUEST", "NEXT_ACTION"]
    # 상대 반응 없이 "좋게 본 부분"만 → 버리고 상대 반응부터 묻는다.
    fake.answer = reading(answers=[(REACTION_GOOD, ["QUALITY_CERT"], "품질 인증은 좋게 봤다고 함")])
    data = coach(client, opp_ids[0], memo=REACTION_MEMO).json()["data"]
    assert reaction_answers(data) == []
    assert data["missingRequired"] == [REACTION, *rest]
    # 부정적인데 "좋게 본 부분" → 그 답은 버리고 "걸린 부분"을 묻는다.
    fake.answer = reading(
        answers=[
            (REACTION, ["NEGATIVE"], "납기는 어렵다는 반응"),
            (REACTION_GOOD, ["QUALITY_CERT"], "품질 인증은 좋게 봤다고 함"),
        ]
    )
    data = coach(client, opp_ids[0], memo=REACTION_MEMO).json()["data"]
    assert reaction_answers(data) == [(REACTION, ["NEGATIVE"], "AI")]
    assert data["missingRequired"] == [REACTION_BAD, *rest]


# ---------------------------------------------------------------------------
# 저장: AI가 채움 표시, 남긴 피드백
# ---------------------------------------------------------------------------


def test_saved_answers_keep_who_filled_them(coach_env):
    """Given 코치가 채운 답과 담당자 답 / When [이대로 저장] / Then 누가 채웠는지 남는다."""
    client, opp_ids, _fake = coach_env
    record(
        client,
        opp_ids[0],
        {
            "status": "IN_PROGRESS",
            "method": "CALL",
            "result": "REACHED",
            "memo": MEMO,
            "answers": [
                {"questionId": "QUOTE_REQUEST", "answerId": "QUOTE", "filledBy": "AI_CONFIRMED"},
                {"questionId": "SWITCH_INTENT", "answerId": "YES", "filledBy": "STAFF"},
                {"questionId": "NEXT_ACTION", "answerId": "RECONTACT"},
            ],
        },
    )
    with session_scope() as session:
        rows = session.execute(
            select(OutcomeAnswer.question_id, OutcomeAnswer.filled_by)
            .where(OutcomeAnswer.opp_id == opp_ids[0])
            .order_by(OutcomeAnswer.created_at, OutcomeAnswer.answer_row_id)
        ).all()
    filled = dict(rows)
    assert filled["QUOTE_REQUEST"] == "AI_CONFIRMED"
    assert filled["SWITCH_INTENT"] == "STAFF"
    # 요청에 없으면 담당자가 고른 답이다(이전 접촉의 답도 이 저장으로 STAFF).
    assert filled["NEXT_ACTION"] == "STAFF" and filled["WHO_TALKED"] == "STAFF"


def test_answer_changed_from_ai_is_kept_as_ai_changed(coach_env):
    """Given AI가 채운 답을 [고치기]에서 바꿈 / When 저장 / Then AI_CHANGED로 남는다."""
    client, opp_ids, _fake = coach_env
    record(
        client,
        opp_ids[0],
        {
            "status": "IN_PROGRESS",
            "method": "CALL",
            "result": "REACHED",
            "answers": [
                {"questionId": "QUOTE_REQUEST", "answerId": "MATERIAL", "filledBy": "AI_CHANGED"}
            ],
        },
    )
    with session_scope() as session:
        filled = session.scalar(
            select(OutcomeAnswer.filled_by).where(
                OutcomeAnswer.opp_id == opp_ids[0], OutcomeAnswer.question_id == "QUOTE_REQUEST"
            )
        )
    assert filled == "AI_CHANGED"


def test_missing_required_is_capped_by_setting(coach_env):
    """Given 설정 상한 1 / When 빠진 필수 질문이 여럿 / Then 질문 파일 순서로 하나만 온다."""
    client, opp_ids, fake = coach_env
    support.change_assistant(coachMaxRequiredQuestions=1)
    # 상대 반응(#985)은 AI가 채웠다. 상한이 없으면 외주처 바꿀 생각 · 다음 할 일 두 개가 빠진다.
    fake.answer = reading(
        answers=[
            ("REACTION", ["NEUTRAL"], "소개서 받아봤다고 함"),
            ("QUOTE_REQUEST", ["QUOTE"], "견적 요청함"),
        ]
    )
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["missingRequired"] == ["SWITCH_INTENT"]
    # 상대 반응을 채우지 못하면(#985) 빠진 것이 셋이고, 파일 맨 앞인 상대 반응 하나만 온다.
    fake.answer = reading(answers=[("QUOTE_REQUEST", ["QUOTE"], "견적 요청함")])
    data = coach(client, opp_ids[0]).json()["data"]
    assert data["missingRequired"] == ["REACTION"]


def test_unknown_filled_by_is_rejected(coach_env):
    client, opp_ids, _fake = coach_env
    response = client.post(
        f"/api/v1/opportunities/{opp_ids[0]}/outcomes",
        json={
            "status": "IN_PROGRESS",
            "method": "CALL",
            "result": "REACHED",
            "answers": [{"questionId": "REPLY", "answerId": "CAME", "filledBy": "AI"}],
        },
        headers=STAFF,
    )
    assert response.status_code == 400, response.text


def test_kept_feedback_shows_in_activity_detail_and_next_coaching(coach_env):
    """Given 피드백 한 줄을 [보고서에 남기기] / When 이력·상세·다음 코칭 / Then 그 줄이 보인다."""
    client, opp_ids, fake = coach_env
    line = "10/21 메모의 납기 걱정에 아직 답을 못 줬어요."
    advice_id = note(client, opp_ids[0], line, kind="ADVICE")
    items = client.get(f"/api/v1/opportunities/{opp_ids[0]}/activity").json()["data"]
    (item,) = [row for row in items if row["kind"] == "ADVICE"]
    assert item["summary"] == f"남긴 피드백 · {line}"
    assert (item["recordId"], item["recordKind"]) == (advice_id, "NOTE")
    detail = client.get(f"/api/v1/opportunities/{opp_ids[0]}").json()["data"]
    assert [(row["noteId"], row["text"]) for row in detail["records"]["advice"]] == [
        (advice_id, line)
    ]
    coach(client, opp_ids[0])
    assert "[남긴 피드백]" in fake.payloads[-1]["input"]
    assert line in fake.payloads[-1]["input"]
    # 잘못 입력으로 표시하면 상세·다음 코칭에서 빠진다.
    cancelled = client.post(
        f"/api/v1/opportunities/{opp_ids[0]}/records/{advice_id}/cancel", json={}, headers=STAFF
    )
    assert cancelled.status_code == 200, cancelled.text
    detail = client.get(f"/api/v1/opportunities/{opp_ids[0]}").json()["data"]
    assert detail["records"]["advice"] == []
    coach(client, opp_ids[0])
    assert line not in fake.payloads[-1]["input"]


@pytest.mark.parametrize("kind", ["ADVICE", "CALL_PREP"])
@pytest.mark.parametrize("text", ["담당 010-0000-0000로 다시", "kim@example.com 회신 확인", "  "])
def test_feedback_with_contact_or_blank_cannot_be_kept(coach_env, text, kind):
    client, opp_ids, _fake = coach_env
    response = client.post(
        f"/api/v1/opportunities/{opp_ids[0]}/notes",
        json={"text": text, "kind": kind},
        headers=STAFF,
    )
    assert response.status_code == 400, response.text
    with session_scope() as session:
        kinds = session.scalars(select(Note.kind).where(Note.opp_id == opp_ids[0])).all()
    assert kind not in kinds


def test_saved_call_prep_shows_in_detail_activity_and_next_coaching(coach_env):
    """Given 다음 통화 준비 두 번 저장 / When 상세·이력·다음 코칭 / Then 가장 최근 것(#750)."""
    client, opp_ids, fake = coach_env
    opp_id = opp_ids[0]
    note(client, opp_id, "샘플이 필요한지 물어보세요.", kind="CALL_PREP")
    lines = ["견적에 넣을 수량을 물어보세요.", "방문 날짜를 정할 수 있는지 물어보세요."]
    prep_id = note(client, opp_id, "\n".join(lines), kind="CALL_PREP")
    detail = client.get(f"/api/v1/opportunities/{opp_id}").json()["data"]
    prep = detail["records"]["callPrep"]
    assert (prep["noteId"], prep["lines"], prep["by"]) == (prep_id, lines, "park-lee")
    # 남긴 피드백 목록에는 섞이지 않는다.
    assert detail["records"]["advice"] == []
    items = client.get(f"/api/v1/opportunities/{opp_id}/activity").json()["data"]
    summaries = [row["summary"] for row in items if row["kind"] == "ADVICE"]
    assert f"다음 통화 준비 · {lines[0]} · {lines[1]}" in summaries
    coach(client, opp_id)
    sent = fake.payloads[-1]["input"]
    assert "[지난 통화 준비]" in sent and lines[1] in sent
    assert "샘플이 필요한지" not in sent  # 가장 최근 한 행만 싣는다
    # 잘못 입력으로 표시하면 그 앞 것이 보인다.
    cancelled = client.post(
        f"/api/v1/opportunities/{opp_id}/records/{prep_id}/cancel", json={}, headers=STAFF
    )
    assert cancelled.status_code == 200, cancelled.text
    detail = client.get(f"/api/v1/opportunities/{opp_id}").json()["data"]
    assert detail["records"]["callPrep"]["lines"] == ["샘플이 필요한지 물어보세요."]


def test_detail_without_call_prep_is_null(coach_env):
    client, opp_ids, _fake = coach_env
    detail = client.get(f"/api/v1/opportunities/{opp_ids[1]}").json()["data"]
    assert detail["records"]["callPrep"] is None


# ---------------------------------------------------------------------------
# 빠진 필수 질문 규칙(AI 아님)과 질문 파일 검사
# ---------------------------------------------------------------------------


@pytest.fixture(scope="module")
def questions() -> SalesQuestions:
    result = check_sales_questions_file(EXAMPLES_DIR / "sales-questions.yaml")
    assert result.errors == []
    return result.questions


@pytest.mark.parametrize(
    ("before", "prior", "now", "expected"),
    [
        # 첫 통화: 누구와 이야기했나 + 다음 할 일
        ("NOT_REACHED", {}, {}, ["WHO_TALKED", "NEXT_ACTION"]),
        # 담당 부서와 연결 → 연결됨으로 넘어가도 그 단계 질문은 이번에 묻지 않는다(바뀜 #742)
        (
            "NOT_REACHED",
            {},
            {"WHO_TALKED": ["RIGHT_PERSON"], "NEXT_ACTION": ["RECONTACT"]},
            [],
        ),
        # 직접 함 → 맡길 공정 있나가 보인다
        ("REACHED", {}, {"PLATING_NOW": ["IN_HOUSE"]}, ["NEED_PROCESS", "NEXT_ACTION"]),
        # 있음(→ 수요 확인) → 연결됨의 맡길 공정만. 수요 확인 단계 질문은 묻지 않는다(바뀜 #742)
        (
            "REACHED",
            {"PLATING_NOW": ["IN_HOUSE"]},
            {"NEED_PROCESS": ["YES"], "NEXT_ACTION": ["QUOTE"]},
            ["CONFIRM_PROCESS"],
        ),
        # 실측 사진의 경우: 샘플을 요청만 받았는데 "샘플 결과는?"을 묻지 않는다(#742 PM 결정)
        (
            "DEMAND_CONFIRMED",
            {"PLATING_NOW": ["OUTSOURCED"]},
            {"SENT_ITEM": ["QUOTE"], "REPLY": ["CAME"], "VISIT_OR_SAMPLE": ["SAMPLE"]},
            ["SWITCH_INTENT", "QUOTE_REQUEST", "NEXT_ACTION"],
        ),
        # 끝 → 어떻게 끝났나, 거절 → 거절 이유(접촉마다, 이번 답만 본다)
        ("VISIT_SAMPLE", {}, {"SAMPLE_RESULT": ["PASS"], "NEXT_ACTION": ["END"]}, ["CLOSE_RESULT"]),
        (
            "VISIT_SAMPLE",
            {"NEXT_ACTION": ["END"], "CLOSE_RESULT": ["LOST"]},
            {"SAMPLE_RESULT": ["FAIL"], "NEXT_ACTION": ["END"], "CLOSE_RESULT": ["LOST"]},
            ["LOST_REASON"],
        ),
    ],
)
def test_missing_required_follows_the_question_file(questions, before, prior, now, expected):
    """단계별 필수 질문 규칙. 표의 기대값은 상대 반응(#985)을 이번에 답한 경우다.

    (바뀜 #985 PM 결정 2026-11-29) 접촉마다 묻는 "상대 반응"이 질문 파일 맨 앞에 생겼다. 다른 필수
    질문의 규칙은 그대로이므로 상대 반응을 "보통"으로 답한 경우에 표의 기대값이 그대로 나오고,
    답하지 않은 경우에는 그 앞에 상대 반응 하나가 더 온다.
    """
    answered = {REACTION: ["NEUTRAL"], **now}
    assert missing_required(questions, prior, answered, SalesStep(before)) == expected
    assert missing_required(questions, prior, now, SalesStep(before)) == [REACTION, *expected]


def test_missing_required_keeps_file_order_up_to_the_limit(questions):
    prior = {"PLATING_NOW": ["OUTSOURCED"]}
    now = {"VISIT_OR_SAMPLE": ["SAMPLE"]}
    before = SalesStep.DEMAND_CONFIRMED
    # 상대 반응(#985)을 답했으면 예전과 같다: 수요 확인 단계의 두 질문이 파일 순서로 온다.
    answered = {REACTION: ["NEUTRAL"], **now}
    assert missing_required(questions, prior, answered, before, limit=2) == [
        "SWITCH_INTENT",
        "QUOTE_REQUEST",
    ]
    # 답하지 않았으면 파일 맨 앞인 상대 반응이 먼저 자리를 차지한다.
    assert missing_required(questions, prior, now, before, limit=2) == [
        REACTION,
        "SWITCH_INTENT",
    ]


# ---------------------------------------------------------------------------
# #985(PM 결정 2026-11-29): 접촉마다 상대 반응을 꼭 묻는다 — 빠진 필수 질문 규칙
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("now", "expected"),
    [
        # 반응을 모르면 상대 반응부터 묻는다. 꼬리(좋게 본·걸린 부분)는 아직 묻지 않는다.
        ({}, [REACTION, "WHO_TALKED", "NEXT_ACTION"]),
        # 긍정적 → 좋게 본 부분만, 부정적 → 걸린 부분만, 보통 → 꼬리 없음
        ({REACTION: ["POSITIVE"]}, [REACTION_GOOD, "WHO_TALKED", "NEXT_ACTION"]),
        ({REACTION: ["NEGATIVE"]}, [REACTION_BAD, "WHO_TALKED", "NEXT_ACTION"]),
        ({REACTION: ["NEUTRAL"]}, ["WHO_TALKED", "NEXT_ACTION"]),
        # 반응과 꼬리를 다 답했으면 둘 다 빠진 목록에 없다.
        (
            {REACTION: ["POSITIVE"], REACTION_GOOD: ["QUALITY_CERT"]},
            ["WHO_TALKED", "NEXT_ACTION"],
        ),
        ({REACTION: ["NEGATIVE"], REACTION_BAD: ["CLAIM"]}, ["WHO_TALKED", "NEXT_ACTION"]),
    ],
)
def test_reaction_questions_are_asked_by_the_answer_of_this_contact(questions, now, expected):
    """Given 첫 통화(연결 전) / When 상대 반응 답이 없음·긍정·부정·보통
    / Then 그 답에 맞는 질문만 묻는다."""
    assert missing_required(questions, {}, now, SalesStep.NOT_REACHED) == expected


def test_reaction_is_asked_again_at_every_contact(questions):
    """Given 지난 접촉에서 반응(긍정적)과 좋게 본 부분을 이미 답함 / When 이번 접촉의 답이 없음
    / Then 상대 반응을 다시 묻고(접촉마다), 지난 답만으로 "좋게 본 부분"을 묻지는 않는다."""
    prior = {
        "WHO_TALKED": ["RIGHT_PERSON"],
        "PLATING_NOW": ["IN_HOUSE"],
        "NEED_PROCESS": ["NO"],
        REACTION: ["POSITIVE"],
        REACTION_GOOD: ["PRICE"],
    }
    assert missing_required(questions, prior, {}, SalesStep.REACHED) == [REACTION, "NEXT_ACTION"]


def test_reaction_questions_stay_ahead_of_step_questions_under_the_limit(questions):
    """Given 수요 확인 단계에서 빠진 필수 질문이 넷 / When 상한 3
    / Then 상대 반응(또는 그 꼬리)이 맨 앞에 남고, 밀려나는 것은 파일 맨 뒤의 "다음 할 일"이다."""
    prior = {"PLATING_NOW": ["OUTSOURCED"]}
    before = SalesStep.DEMAND_CONFIRMED
    assert missing_required(questions, prior, {}, before) == [
        REACTION,
        "SWITCH_INTENT",
        "QUOTE_REQUEST",
        "NEXT_ACTION",
    ]
    assert missing_required(questions, prior, {}, before, limit=3) == [
        REACTION,
        "SWITCH_INTENT",
        "QUOTE_REQUEST",
    ]
    negative = {REACTION: ["NEGATIVE"]}
    assert missing_required(questions, prior, negative, before, limit=3) == [
        REACTION_BAD,
        "SWITCH_INTENT",
        "QUOTE_REQUEST",
    ]


def test_step_after_only_moves_forward(questions):
    assert step_after(questions, SalesStep.MATERIAL_QUOTE, {"PLATING_NOW": ["OUTSOURCED"]}) == (
        SalesStep.MATERIAL_QUOTE
    )
    assert step_after(questions, SalesStep.REACHED, {"QUOTE_REQUEST": ["MATERIAL"]}) == (
        SalesStep.MATERIAL_QUOTE
    )


def test_step_after_reaches_reached_for_a_connected_call(questions):
    """(#748) 코치는 '연결됨' 접촉에만 쓰므로 답이 없어도 '연결됨'까지 간다.

    다른 부서·안내만을 고르면 그대로다."""
    assert step_after(questions, SalesStep.NOT_REACHED, {}) == SalesStep.REACHED
    assert step_after(questions, SalesStep.NOT_REACHED, {"NEXT_ACTION": ["VISIT"]}) == (
        SalesStep.REACHED
    )
    for held in ("OTHER_DEPT", "GUIDE_ONLY"):
        assert step_after(questions, SalesStep.NOT_REACHED, {"WHO_TALKED": [held]}) == (
            SalesStep.NOT_REACHED
        )
    assert step_after(questions, SalesStep.NOT_REACHED, {"PLATING_NOW": ["OUTSOURCED"]}) == (
        SalesStep.DEMAND_CONFIRMED
    )


def _questions_with(tmp_path, coach_line, question_id="NEED_PROCESS"):
    source = (EXAMPLES_DIR / "sales-questions.yaml").read_text(encoding="utf-8")
    lines = source.split("\n")
    start = lines.index(f"  - id: {question_id}")
    index = next(i for i in range(start, len(lines)) if lines[i].startswith("    coach:"))
    lines[index] = f"    coach: {coach_line}"
    path = tmp_path / "sales-questions.yaml"
    path.write_text("\n".join(lines), encoding="utf-8")
    return check_sales_questions_file(path)


@pytest.mark.parametrize(
    ("coach_line", "question_id", "message"),
    [
        (
            "{ fill: AI, requiredWhen: { answers: { PLATING_NOW: [IN_HOUSE] } } }",
            "NEED_PROCESS",
            "required: true일 때만",
        ),
        (
            "{ fill: AI, required: true, requiredWhen: { answers: { NOPE: [YES] } } }",
            "NEED_PROCESS",
            "쓸 수 없는 질문",
        ),
        (
            "{ fill: AI, required: true, requiredWhen: { answers: { PLATING_NOW: [NOPE] } } }",
            "NEED_PROCESS",
            "없는 보기",
        ),
        ("{ fill: AI }", "CONFIRM_PROCESS", "SUGGEST나 STAFF만"),
        ("{ fill: MAYBE }", "NEED_PROCESS", "fill"),
        (
            "{ fill: AI, keyword: 가나다라마바사아자차카타파하가나다라마바사 }",
            "NEED_PROCESS",
            "keyword",
        ),
        ("{ fill: AI, unknown: 1 }", "NEED_PROCESS", "unknown"),
    ],
)
def test_bad_coach_field_is_rejected(tmp_path, coach_line, question_id, message):
    result = _questions_with(tmp_path, coach_line, question_id)
    assert result.questions is None
    assert any(message in f"{error.path} {error.message}" for error in result.errors), result.errors


def test_fake_reading_dates_follow_the_clock_at_call_time(monkeypatch):
    """#931 Given 자정을 넘겨 시계가 하루 뒤로 감 / When 가짜 답을 만듦
    / Then 그때의 "3일 뒤"가 들어간다.

    예전처럼 파일을 읽을 때 만들어 두면 자정 뒤에도 전날 기준 날짜가 남아 CI가 실패했다.
    """
    before = json.loads(full_reading())["nextSchedule"]["date"]
    later = utcnow() + timedelta(days=1)
    monkeypatch.setattr(f"{__name__}.utcnow", lambda: later)
    after = json.loads(full_reading())["nextSchedule"]["date"]
    assert after == (later.astimezone(KST).date() + timedelta(days=3)).isoformat()
    assert after != before


# ---------------------------------------------------------------------------
# #958(PM 결정 2026-11-26): 비어 있는 공정·소재·산업을 코치가 피드백 한 줄로 짚는다
# (필수 입력은 없음)
# ---------------------------------------------------------------------------


def _set_company_values(opp_id, *, material=None, industries=None, source=None, keep_links=True):
    from geosan.opportunity.models import OppProcessLink

    with session_scope() as session:
        rows = list(
            session.scalars(
                select(OppProcessLink).where(
                    OppProcessLink.opp_id == opp_id, OppProcessLink.superseded_at.is_(None)
                )
            )
        )
        for row in rows:
            if keep_links:
                row.state, row.applied_material = "CONFIRMED", material
            else:
                row.superseded_at = utcnow()
        customer = session.get(Customer, session.get(Opportunity, opp_id).customer_id)
        customer.industries, customer.industries_source = industries, source


def test_empty_company_values_go_out_for_one_feedback_line(coach_env):
    """Given 확정 공정·소재·확정 산업이 없는 회사 / When 코치
    Then 보내는 기록에 "[비어 있는 회사 값] 공정 · 소재 · 산업", 지시문에 짚는 규칙이 있다."""
    client, opp_ids, fake = coach_env
    _set_company_values(opp_ids[0], industries=["기계·설비"], source="AI", keep_links=False)
    assert coach(client, opp_ids[0]).status_code == 200
    payload = fake.payloads[-1]
    assert "[비어 있는 회사 값]\n공정 · 소재 · 산업" in payload["input"]
    assert "[비어 있는 회사 값] 아래 [비어 있는 회사 값]에" in payload["instructions"]


def test_filled_company_values_say_nothing_is_missing(coach_env):
    """Given 확정 공정(소재 알루미늄)·담당자 확정 산업 / When 코치
    Then "[비어 있는 회사 값] 없음"."""
    client, opp_ids, fake = coach_env
    _set_company_values(opp_ids[0], material="AL", industries=["기계·설비"], source="STAFF")
    assert coach(client, opp_ids[0]).status_code == 200
    assert "[비어 있는 회사 값]\n없음" in fake.payloads[-1]["input"]


def test_material_answer_is_one_value_from_the_list_and_not_the_same_as_now(coach_env):
    """Given 소재 질문 답(하나·둘·목록 밖·지금과 같음) / When 코치
    Then 목록 안 하나이고 지금 값과 다른 답만 제안(SUGGEST)으로 남는다."""
    client, opp_ids, fake = coach_env
    memo = "알루미늄 부품이 대부분이고 철 브라켓도 있다고 함"
    _set_company_values(opp_ids[0], material="FE", industries=["기계·설비"], source="STAFF")
    cases = [
        (["AL", "FE"], None),  # 둘이면 버림
        (["WOOD"], None),  # 목록 밖이면 버림
        (["FE"], None),  # 지금 소재와 같으면 버림
        (["AL"], ["AL"]),
    ]
    for ids, kept in cases:
        fake.answer = reading(answers=[("CONFIRM_MATERIAL", ids, "알루미늄 부품이 대부분")])
        data = coach(client, opp_ids[0], memo=memo).json()["data"]
        found = [row for row in data["answers"] if row["questionId"] == "CONFIRM_MATERIAL"]
        if kept is None:
            assert found == [], ids
        else:
            assert found == [
                {
                    "questionId": "CONFIRM_MATERIAL",
                    "answerIds": kept,
                    "quote": "알루미늄 부품이 대부분",
                    "fill": "SUGGEST",
                }
            ]
