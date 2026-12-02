"""#743: 영업 비서가 "같이 들를 곳"을 알고, 대시보드에 하루 한 번 "오늘 정리"를 쓴다.

실제 임시 DB·실제 API, 외부 AI는 가짜 응답이다(소켓도 막혀 있다). 가짜 어댑터가 받은 글을 붙잡아
"무엇이 나갔는지"를 본다. 같이 들를 곳은 대시보드 지도(#673)와 같은 계산이다: 반경은 설정
`visitGroupRadiusKm`, 근처 회사는 관심 기업만. 거리는 프로그램이 재고 AI는 문장만 쓴다.
모든 자료는 가상이다(거산 실제 사양 아님). 주소·전화·이름은 지어낸 것이다.
"""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from geosan.api.app import create_app
from geosan.config.app_settings import read_app_settings, sync_app_settings
from geosan.evidence import assistant_llm
from geosan.evidence.transfer import KST
from geosan.opportunity.models import Customer, Opportunity
from geosan.storage.base import utcnow
from geosan.storage.session import session_scope
from geosan.workflows.flow_evaluate import run_evaluation
from tests.unit.u7.test_bookmark import set_bookmark
from tests.unit.u7.test_dashboard import record
from tests.unit.u7.test_dashboard_breakdown import add_company
from tests.unit.u7.test_dashboard_breakdown import brochure_env as brochure_env
from tests.unit.u7.test_peers import note
from tests.unit.u7.test_sales_assistant import (
    STAFF,
    VIEWER,
    FakeAI,
    ask,
    change_assistant,
    logs,
    use_external_ai,
)

DAILY_URL = "/api/v1/assistant/daily"

# 위도 0.01도 ≈ 1.1km. 중심 회사는 (38, 127.5). mid는 가깝지만 관심 기업이 아니다.
PLACES = {
    "anchor": (38.0, 127.5),
    "near": (38.01, 127.5),
    "far": (38.1, 127.5),
    "mid": (38.02, 127.5),
    "hold": (38.3, 127.5),
}
BOOKMARKED = ("anchor", "near", "far", "hold")

ADDRESS = "충청남도 천안시 서북구 성거읍 시험로 10"
MAIN_PHONE = "041-000-0000"
SCHEDULE_NOTE = "윤서연 매니저에게 견적 회신 전화"
CONTACT_MEMO = "홍길동이 검토 중이라고만 함"
NOTE_TEXT = "철수 씨가 실무. 직통 010-0000-0000, kim@example.com"
# 보내는 글에 하나라도 있으면 안 되는 것: 주소·좌표·대표번호·메모·일정 글·사람 이름·담당자 키.
FORBIDDEN = [
    ADDRESS,
    "성거읍",
    "38.01",
    "38.1,",
    "127.5",
    MAIN_PHONE,
    "윤서연",
    "견적 회신 전화",
    "홍길동",
    "검토 중이라고만",
    "철수 씨",
    "010-0000-0000",
    "kim@example.com",
    "park-lee",
]


def today():
    return utcnow().astimezone(KST).date()


@pytest.fixture
def daily_env(brochure_env, monkeypatch):
    """관심 기업 4곳(anchor·near·far·hold)과 목록에만 있는 가까운 회사 1곳(mid)."""
    ids = {name: add_company(brochure_env, f"daily-{name}") for name in PLACES}
    assert run_evaluation().ok
    with session_scope() as session:
        settings = read_app_settings(session)
        settings.geosan.lat, settings.geosan.lng = 37.9, 127.5
        settings.geocoding.enabled = False
        sync_app_settings(session, settings)
        for name, (lat, lng) in PLACES.items():
            customer = session.get(Customer, session.get(Opportunity, ids[name]).customer_id)
            customer.name = f"가상 {name}"
            customer.lat, customer.lng, customer.geocode_source = lat, lng, "CSV"
            customer.address = ADDRESS
            customer.main_phone = MAIN_PHONE
    use_external_ai()
    monkeypatch.setenv("OPENAI_API_KEY", "test-only-placeholder")
    fake = FakeAI()
    monkeypatch.setattr(assistant_llm, "_post", fake)
    with TestClient(create_app()) as client:
        for name in BOOKMARKED:
            assert set_bookmark(client, ids[name], True).status_code == 200
        yield client, ids, fake


def seed(client, ids):
    """anchor: 오늘 방문해 접촉으로 옮기고 내일 다시 방문 / hold: 보류 / near: 메모만."""
    record(
        client,
        ids["anchor"],
        {
            "status": "IN_PROGRESS",
            "method": "VISIT",
            "result": "REACHED",
            "attemptedAt": today().isoformat(),
            "memo": CONTACT_MEMO,
            "nextScheduleAt": (today() + timedelta(days=1)).isoformat(),
            "nextScheduleNote": SCHEDULE_NOTE,
        },
    )
    record(client, ids["hold"], {"status": "ON_HOLD"})
    note(client, ids["near"], NOTE_TEXT)


def daily(client, headers=STAFF):
    return client.get(DAILY_URL, headers=headers)


def calls():
    return sum(row[3] for row in logs())


# ---------------------------------------------------------------------------
# [묻기]가 같이 들를 곳을 안다
# ---------------------------------------------------------------------------


def test_ask_context_carries_visit_groups_with_names_distance_stage_and_date(daily_env):
    """Given 내일 방문할 회사 근처 1.1km에 관심 기업 / When "오늘 방문 어디야?" / Then 그 줄."""
    client, ids, fake = daily_env
    seed(client, ids)
    response = ask(client, "오늘 방문 어디야?")
    assert response.status_code == 200, response.text
    sent = fake.payloads[0]["input"]
    assert "같이 들를 곳" in sent and "5km" in sent
    tomorrow = today() + timedelta(days=1)
    line = next(row for row in sent.splitlines() if row.startswith(f"- {tomorrow.isoformat()}("))
    assert "가상 anchor(진행 중)" in line and "가상 near 1.1km(관심)" in line
    # 반경 밖(far 11km)·관심 아닌 가까운 회사(mid)는 같이 들를 곳이 아니다.
    assert "가상 far" not in line and "가상 mid" not in sent
    # 일정 줄 묶음은 그대로다(usedQueries 그대로).
    assert response.json()["data"]["usedQueries"][3] == "SCHEDULE"


def test_ask_context_never_carries_address_coordinates_phone_or_memo(daily_env):
    client, ids, fake = daily_env
    seed(client, ids)
    assert ask(client, "오늘 방문 어디야?").status_code == 200
    for planted in FORBIDDEN:
        assert planted not in fake.sent, planted


def test_visit_radius_comes_from_settings(daily_env):
    """Given 반경 설정 15km / When 질문 / Then 11km 떨어진 관심 기업도 같이 들를 곳에 든다."""
    client, ids, fake = daily_env
    seed(client, ids)
    with session_scope() as session:
        settings = read_app_settings(session)
        settings.visit_group_radius_km = 15
        sync_app_settings(session, settings)
    assert ask(client, "오늘 방문 어디야?").status_code == 200
    assert "15km" in fake.sent and "가상 far 11.1km(관심)" in fake.sent


# ---------------------------------------------------------------------------
# 아침 정리: 하루 한 번
# ---------------------------------------------------------------------------


def test_daily_brief_is_written_once_and_reused_the_same_day(daily_env):
    """Given 일정·단계 이동·보류 / When 오늘 정리 두 번 / Then 호출 한 번, 두 번째는 다시 쓴다."""
    client, ids, fake = daily_env
    seed(client, ids)
    fake.answer = "- 내일 가상 anchor 방문, 근처 1.1km 가상 near도 들르세요."
    first = daily(client)
    assert first.status_code == 200, first.text
    data = first.json()["data"]
    assert data["summary"] == fake.answer and data["aiGenerated"] is True
    assert data["reused"] is False and data["day"] == today().isoformat()
    assert {item["name"] for item in data["sources"]} == {"가상 anchor", "가상 near"}
    second = daily(client)
    assert second.status_code == 200
    again = second.json()["data"]
    assert again["reused"] is True and again["summary"] == data["summary"]
    assert again["generatedAt"] == data["generatedAt"]
    assert len(fake.payloads) == 1 and calls() == 1


def test_daily_brief_sends_schedule_visits_moves_and_held_companies_only(daily_env):
    client, ids, fake = daily_env
    seed(client, ids)
    assert daily(client).status_code == 200
    sent = fake.payloads[0]["input"]
    tomorrow = today() + timedelta(days=1)
    for expected in (
        f"오늘: {today().isoformat()}",
        "놓친 일정",
        f"{tomorrow.isoformat()}",
        "가상 anchor(진행 중) → 가상 near 1.1km(관심)",
        f"{today().isoformat()} | 가상 anchor | 미접촉 → 접촉",
        "가상 hold",
    ):
        assert expected in sent, expected
    for planted in FORBIDDEN:
        assert planted not in fake.sent, planted
    assert fake.payloads[0]["store"] is False


def test_daily_brief_with_switch_off_calls_nothing(daily_env):
    """Given 영업 기록 스위치 꺼짐 / When 오늘 정리 / Then 422, 외부 호출 0."""
    client, ids, fake = daily_env
    seed(client, ids)
    use_external_ai(salesRecordsEnabled=False)
    response = daily(client)
    assert response.status_code == 422
    assert response.json()["error"]["kind"] == "SALES_RECORDS_DISABLED"
    assert fake.payloads == [] and calls() == 0


def test_switch_off_after_writing_does_not_hand_back_the_saved_brief(daily_env):
    client, ids, fake = daily_env
    seed(client, ids)
    assert daily(client).status_code == 200
    use_external_ai(salesRecordsEnabled=False)
    assert daily(client).status_code == 422
    assert len(fake.payloads) == 1


def test_daily_brief_over_the_daily_question_limit_calls_nothing(daily_env):
    """Given 하루 한도 1, [묻기] 1번 / When 오늘 정리 / Then 503 ASSISTANT_LIMIT, 호출 더 없음."""
    client, ids, fake = daily_env
    seed(client, ids)
    change_assistant(dailyQuestionLimit=1)
    assert ask(client, "오늘 방문 어디야?").status_code == 200
    response = daily(client)
    assert response.status_code == 503
    assert response.json()["error"]["kind"] == "ASSISTANT_LIMIT"
    assert len(fake.payloads) == 1 and calls() == 1


def test_daily_brief_over_the_monthly_limit_calls_nothing(daily_env):
    client, ids, fake = daily_env
    seed(client, ids)
    use_external_ai(monthlyCallLimit=0)
    response = daily(client)
    assert response.status_code == 503
    assert response.json()["error"]["kind"] == "LLM_LIMIT"
    assert fake.payloads == [] and calls() == 0


def test_saved_brief_is_handed_back_even_when_the_limit_is_now_full(daily_env):
    """한도는 부를 때만 센다. 이미 쓴 오늘 정리는 한도가 차도 다시 보인다(호출이 없다)."""
    client, ids, fake = daily_env
    seed(client, ids)
    assert daily(client).status_code == 200
    change_assistant(dailyQuestionLimit=1)
    response = daily(client)
    assert response.status_code == 200 and response.json()["data"]["reused"] is True
    assert len(fake.payloads) == 1


def test_next_day_writes_a_new_brief(daily_env, monkeypatch):
    client, ids, fake = daily_env
    seed(client, ids)
    assert daily(client).status_code == 200
    later = utcnow() + timedelta(days=1)
    monkeypatch.setattr("geosan.api.routes.assistant.utcnow", lambda: later)
    response = daily(client)
    assert response.status_code == 200 and response.json()["data"]["reused"] is False
    assert len(fake.payloads) == 2


def test_failed_reply_is_not_saved_and_is_an_error(daily_env):
    """Given AI가 답을 끝까지 못 줌 / When 오늘 정리 / Then 503, 기억하지 않아 다음에 다시 부름."""
    client, ids, fake = daily_env
    seed(client, ids)
    fake.status = "incomplete"
    response = daily(client)
    assert response.status_code == 503 and response.json()["error"]["kind"] == "LLM_FAILED"
    fake.status = "completed"
    assert daily(client).json()["data"]["reused"] is False
    assert len(fake.payloads) == 2


@pytest.mark.parametrize("headers", [VIEWER, {}])
def test_viewer_and_missing_staff_key_are_forbidden(daily_env, headers):
    client, ids, fake = daily_env
    seed(client, ids)
    assert daily(client, headers=headers).status_code == 403
    assert fake.payloads == [] and logs() == []


def test_nothing_to_summarise_sends_nothing(daily_env):
    """Given 일정·단계 이동·보류가 하나도 없음 / When 오늘 정리 / Then 422, 나간 것 없음."""
    client, _ids, fake = daily_env
    response = daily(client)
    assert response.status_code == 422
    assert response.json()["error"]["kind"] == "ASSISTANT_NO_RECORDS"
    assert fake.payloads == [] and logs() == []


def test_daily_brief_changes_nothing_but_transfer_log(daily_env):
    from tests.unit.u7.test_sales_assistant import row_counts

    client, ids, _fake = daily_env
    seed(client, ids)
    before = row_counts()
    assert daily(client).status_code == 200
    assert row_counts() == before


# ---------------------------------------------------------------------------
# PM 결정 2026-11-14 후속: 일정 질문의 지시문, 뒤로 간 단계 이동 빼기
# ---------------------------------------------------------------------------


def test_schedule_question_instructions_ask_to_add_missed_schedule_and_visits(daily_env):
    """Given 오늘 일정 없음 / When "이번 주 방문 어디야?" / Then 지시문·조회 자료에 재료."""
    client, ids, fake = daily_env
    seed(client, ids)
    assert ask(client, "이번 주 방문 어디야?").status_code == 200
    (payload,) = fake.payloads
    instructions = payload["instructions"]
    assert "오늘 일정이 없으면 '오늘 일정은 없음'이라고 쓰고" in instructions
    assert "놓친 일정과 같이 들를 곳만 짧게 덧붙인다" in instructions
    # 지어내지 않는다는 원칙은 그대로다.
    assert "지어내지 않는다" in instructions
    sent = payload["input"]
    assert "놓친 일정: " in sent and "오늘: 없음" in sent
    assert "가상 anchor(진행 중) → 가상 near 1.1km(관심)" in sent


def test_daily_brief_leaves_out_backward_stage_moves(daily_env):
    """Given 접촉 → 미접촉 → 다시 접촉 / When 오늘 정리 / Then 앞으로 간 이동 한 번만 싣는다."""
    client, ids, fake = daily_env
    seed(client, ids)
    record(client, ids["anchor"], {"status": "NOT_EXECUTED"})
    record(client, ids["anchor"], {"status": "IN_PROGRESS"})
    assert daily(client).status_code == 200
    sent = fake.payloads[0]["input"]
    assert sent.count("| 가상 anchor | 미접촉 → 접촉") == 1
    assert "접촉 → 미접촉" not in sent
    assert "| 가상 hold | 미접촉 → 보류" in sent  # 보류로 바뀐 것은 싣는다.


def test_daily_brief_leaves_out_moves_from_cancelled_records(daily_env):
    """Given 견적·샘플 기록을 잘못 입력으로 취소 / When 오늘 정리 / Then 그 이동도 되돌림도 없다."""
    from sqlalchemy import select

    from geosan.records.models import Outcome

    client, ids, fake = daily_env
    seed(client, ids)
    record(client, ids["near"], {"status": "IN_PROGRESS"})
    record(client, ids["near"], {"status": "SAMPLE_OR_REGISTRATION_APPROVED"})
    with session_scope() as session:
        outcome_id = session.scalar(
            select(Outcome.outcome_id).where(
                Outcome.opp_id == ids["near"],
                Outcome.status == "SAMPLE_OR_REGISTRATION_APPROVED",
            )
        )
    response = client.post(
        f"/api/v1/opportunities/{ids['near']}/records/{outcome_id}/cancel",
        json={"reason": "가상 취소"},
        headers=STAFF,
    )
    assert response.status_code == 200, response.text
    assert daily(client).status_code == 200
    sent = fake.payloads[0]["input"]
    assert "| 가상 near | 미접촉 → 접촉" in sent
    assert "견적·샘플" not in sent and "→ 미접촉" not in sent


# ---------------------------------------------------------------------------
# #1044 오늘 정리: 먼저 볼 회사의 최근 기록(조회 5) · 줄 모양 지시문 · 읽기 중단 한도
# ---------------------------------------------------------------------------


def seed_with_answers(client, ids):
    """anchor: 오늘 방문해 고른 답 둘을 남기고 내일 다시 방문 / hold: 보류."""
    record(
        client,
        ids["anchor"],
        {
            "status": "IN_PROGRESS",
            "method": "VISIT",
            "result": "REACHED",
            "attemptedAt": today().isoformat(),
            "memo": CONTACT_MEMO,
            "nextScheduleAt": (today() + timedelta(days=1)).isoformat(),
            "nextScheduleNote": SCHEDULE_NOTE,
            "answers": [
                {"questionId": "INTEREST", "answerId": "HIGH"},
                {"questionId": "PLATING_NOW", "answerId": "OUTSOURCED"},
            ],
        },
    )
    record(client, ids["hold"], {"status": "ON_HOLD"})


def test_daily_brief_sends_focus_companies_with_picked_answers_and_days_ago(daily_env):
    """Given 오늘 방문에서 관심 '높음'을 고른 회사 / When 오늘 정리 / Then 조회 5에 단계·다음 일정·
    마지막 접촉(며칠 전)과 고른 답이 실리고, 메모·일정 글·주소·전화는 여전히 나가지 않는다."""
    client, ids, fake = daily_env
    seed_with_answers(client, ids)
    assert daily(client).status_code == 200
    sent = fake.payloads[0]["input"]
    assert "[조회 5. 먼저 볼 회사의 최근 기록]" in sent
    focus = sent.split("[조회 5.", 1)[1]
    anchor_line = next(line for line in focus.splitlines() if line.startswith("■ 가상 anchor"))
    assert "| 접촉 |" in anchor_line and "| 관심 |" in anchor_line
    assert "(1일 뒤)" in anchor_line and "(오늘) 방문 연결됨 · 접촉 1회" in anchor_line
    assert "(오늘) 관심 정도는? → " in focus
    assert "(오늘) 지금 도금은 어떻게 하나요? → " in focus
    assert "■ 가상 hold | 보류" in focus
    # 단계가 움직인 anchor가 보류 회사보다 먼저 온다.
    assert focus.index("■ 가상 anchor") < focus.index("■ 가상 hold")
    for planted in FORBIDDEN:
        assert planted not in fake.sent, planted


def test_daily_focus_is_capped(daily_env, monkeypatch):
    from geosan.api import assistant_context

    client, ids, fake = daily_env
    seed_with_answers(client, ids)
    monkeypatch.setattr(assistant_context, "DAILY_FOCUS_MAX", 1)
    assert daily(client).status_code == 200
    focus = fake.payloads[0]["input"].split("[조회 5.", 1)[1]
    assert sum(line.startswith("■ ") for line in focus.splitlines()) == 1


def test_daily_instructions_ask_for_sections_reasons_and_short_dates(daily_env):
    client, ids, fake = daily_env
    seed_with_answers(client, ids)
    assert daily(client).status_code == 200
    instructions = fake.payloads[0]["instructions"]
    for expected in ("# 먼저 할 일", "   이유:", "   첫마디:", "# 같이 들를 곳", "# 오래 멈춘 곳"):
        assert expected in instructions, expected
    assert "최대 3곳" in instructions and "12/3(목)" in instructions


def test_daily_brief_waits_past_the_usual_read_limit(daily_env, monkeypatch):
    """Given 읽기 한도보다 늦은 AI 답 / When 오늘 정리 / Then 끊지 않고 200(전엔 첫 요약 500)."""
    import time

    from geosan.api import app as app_module

    client, ids, fake = daily_env
    seed_with_answers(client, ids)
    monkeypatch.setattr(app_module, "GET_TIMEOUT_SECONDS", 0.05)
    monkeypatch.setattr(app_module, "LONG_GET_TIMEOUT_SECONDS", {DAILY_URL: 5.0})
    slow = fake.__call__

    def late(payload, key, deadline):
        time.sleep(0.3)
        return slow(payload, key, deadline)

    monkeypatch.setattr(assistant_llm, "_post", late)
    response = daily(client)
    assert response.status_code == 200, response.text
    # 다른 읽기는 그대로 짧은 한도다.
    assert app_module.get_timeout_seconds("/api/v1/dashboard") == 0.05


def test_held_company_line_carries_days_since_last_contact(daily_env):
    """Given 3일 전 통화 뒤 보류 / When 오늘 정리 / Then 조회 4 줄에 '(3일 전)'이 붙는다."""
    client, ids, fake = daily_env
    three_days_ago = today() - timedelta(days=3)
    record(
        client,
        ids["hold"],
        {
            "status": "ON_HOLD",
            "method": "CALL",
            "result": "REACHED",
            "attemptedAt": three_days_ago.isoformat(),
        },
    )
    assert daily(client).status_code == 200
    held = fake.payloads[0]["input"].split("[조회 4.", 1)[1].split("[조회 5.", 1)[0]
    assert f"가상 hold | {three_days_ago.isoformat()}(" in held and "(3일 전)" in held


def test_in_progress_company_without_next_schedule_is_a_focus_company(daily_env):
    """#1050 Given 일정·보류·고른 답 없이 7일 전 방문만 남은 진행 중 회사(배포 서버 모습)
    When 오늘 정리
    Then 조회 5에 '다음 일정 없음'·'(7일 전)'과 함께 실리고 근거 링크 후보가 되며,
    지시문은 그것도 이유로 쓰게 하고 '기록에 없음' 이유 줄을 쓰지 않게 한다."""
    client, ids, fake = daily_env
    week_ago = today() - timedelta(days=7)
    record(
        client,
        ids["near"],
        {
            "status": "IN_PROGRESS",
            "method": "VISIT",
            "result": "REACHED",
            "attemptedAt": week_ago.isoformat(),
        },
    )
    fake.answer = (
        "# 먼저 할 일\n1. 가상 near — 다음 연락 일정 잡기\n   이유: 7일 전 방문 · 다음 일정 없음"
    )
    response = daily(client)
    assert response.status_code == 200, response.text
    focus = fake.payloads[0]["input"].split("[조회 5.", 1)[1]
    near_line = next(line for line in focus.splitlines() if line.startswith("■ 가상 near"))
    assert "| 다음 일정 없음 |" in near_line and "(7일 전) 방문 연결됨" in near_line
    assert [item["name"] for item in response.json()["data"]["sources"]] == ["가상 near"]
    instructions = fake.payloads[0]["instructions"]
    assert "'7일 전 방문 · 다음 일정 없음'도 이유다" in instructions
    assert "이유 줄에 '기록에 없음'을 쓰지 않는다" in instructions
