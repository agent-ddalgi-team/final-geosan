"""#997 2단계: 메모 글에서 뽑은 사실을 담당자 확인 뒤 기업 정보에 올리고·고치고·내린다.

가상 입력(A정밀 가상 사례와 이름만 바꾼 가상 회사)·실제 임시 DB(SQLite)·실제 API로 확인한다.
이 창구는 AI·외부 호출이 없다(AI가 뽑는 쪽은 test_memo_read.py가 가짜 응답으로 본다).
담당자 키는 예시 설정의 역할 이름이다(영업 담당 park-lee, 검수 담당 kim-gwajang, 보기 전용 viewer).
메모 글과 전화번호는 모두 지어낸 것이다.
"""

from __future__ import annotations

import sqlite3
from pathlib import Path

import pytest
from alembic import command
from sqlalchemy import func, literal_column, select

from geosan.api.routes.memo_facts import MAX_ITEMS
from geosan.config.models import AppSetting
from geosan.evaluation.models import EvaluationRun
from geosan.evidence.transfer import KST, TransferLog
from geosan.records.models import LearnedFact, MemoFact, Note, Outcome, OutcomeAnswer
from geosan.storage.base import utcnow
from geosan.storage.migrate import alembic_config, current_revisions, downgrade, upgrade_to_head
from geosan.storage.session import session_scope
from tests.unit.u1.test_sales_questions import card_of
from tests.unit.u7 import test_dashboard as support
from tests.unit.u7.test_peers import note

dashboard_env = support.dashboard_env
record = support.record

BEFORE = "rec_022"
HEAD = "rec_024"
# 이 표(rec_023) 뒤의 이전 파일이 더한 표. 최신으로 올리면 같이 생긴다(#1025 rec_024).
LATER_TABLES = {"rec_deal_estimate"}
MEMO = "내년 1월부터 니켈도금 물량이 생긴다고 함. 지금 업체는 납기가 늦어 불만"
LINE_MEMO = "설비를 한 대 더 들일 계획이라고 함"
FACT = "내년 1월부터 니켈도금 물량이 생김"
FIXED = "내년 2월부터 니켈도금 물량이 생김"


def today():
    return utcnow().astimezone(KST).date().isoformat()


def detail(client, opp_id):
    return client.get(f"/api/v1/opportunities/{opp_id}").json()["data"]


def facts_of(client, opp_id):
    return detail(client, opp_id)["records"]["memoFacts"]


def activity(client, opp_id):
    return client.get(f"/api/v1/opportunities/{opp_id}/activity").json()["data"]


def contact_with_memo(client, opp_id, memo=LINE_MEMO):
    """한 줄 메모가 있는 통화를 저장하고 그 접촉의 활동 이력 줄 번호를 돌려준다."""
    body = {"status": "IN_PROGRESS", "method": "CALL", "result": "REACHED"}
    record(
        client, opp_id, {**body, "attemptedAt": "2026-10-20", **({"memo": memo} if memo else {})}
    )
    return next(
        row["recordId"] for row in activity(client, opp_id) if row.get("recordKind") == "OUTCOME"
    )


def item(source_id, text=FACT, kind="NOTE", decision="SHOWN", **extra):
    return {
        "text": text,
        "sourceRecordKind": kind,
        "sourceRecordId": source_id,
        "decision": decision,
        **extra,
    }


def post(client, opp_id, *items, staff="park-lee"):
    return client.post(
        f"/api/v1/opportunities/{opp_id}/memo-facts",
        json={"items": list(items)},
        headers={"X-Staff-Key": staff},
    )


def saved(client, opp_id, *items, staff="park-lee"):
    response = post(client, opp_id, *items, staff=staff)
    assert response.status_code == 200, response.text
    return response.json()["data"]["memoFacts"]


def cancel(client, opp_id, record_id):
    response = client.post(
        f"/api/v1/opportunities/{opp_id}/records/{record_id}/cancel",
        json={"reason": "잘못 적음"},
        headers={"X-Staff-Key": "park-lee"},
    )
    assert response.status_code == 200, response.text


def rows():
    """저장된 행(저장 순서)."""
    with session_scope() as session:
        found = session.scalars(select(MemoFact).order_by(literal_column("rowid")))
        return [(row.fact_key, row.text, row.decision, row.staff_key) for row in found]


def counts():
    """사실 저장이 건드리면 안 되는 표들의 행 수."""
    with session_scope() as session:
        return {
            model.__tablename__: session.scalar(select(func.count()).select_from(model))
            for model in (EvaluationRun, Note, Outcome, OutcomeAnswer, TransferLog, LearnedFact)
        }


def set_memo_line_limit(limit):
    with session_scope() as session:
        row = session.get(AppSetting, "records")
        row.value = {**row.value, "memoLineMaxLength": limit}


def one_error(response, path):
    """400이고 틀린 칸이 그 하나뿐인지 본 뒤 그 이유 글을 돌려준다."""
    assert response.status_code == 400, response.text
    (field,) = response.json()["error"]["fields"]
    assert field["path"] == path
    return field["message"]


@pytest.fixture
def fact_env(dashboard_env):
    """회사 a에 메모 하나. 아직 올린 글은 없다."""
    client, opp_ids = dashboard_env
    return client, opp_ids, note(client, opp_ids[0], MEMO)


# ---------------------------------------------------------------------------
# 올리기와 목록 모양


def test_nothing_raised_gives_an_empty_list(fact_env):
    client, opp_ids, _ = fact_env
    assert facts_of(client, opp_ids[0]) == []


def test_raised_fact_is_listed_with_its_source_memo(fact_env):
    """Given 메모가 있는 회사 / When 그 메모에서 나온 글을 올림
    / Then 상세의 목록에 그 글과 근거 메모(활동 이력 줄 번호)·날짜·올린 담당자가 보인다."""
    client, opp_ids, note_id = fact_env
    (fact,) = saved(client, opp_ids[0], item(note_id, f"  {FACT}  "))
    assert fact["factKey"].startswith("mfact-")
    assert fact["decidedAt"]
    assert fact == {
        "factKey": fact["factKey"],
        "text": FACT,  # 앞뒤 빈칸은 뗀다
        "sourceRecordKind": "NOTE",
        "sourceRecordId": note_id,
        "day": today(),
        "edited": False,
        "staffKey": "park-lee",
        "staffName": "영업 담당",
        "decidedAt": fact["decidedAt"],
    }
    assert facts_of(client, opp_ids[0]) == [fact]
    # 근거 번호는 활동 이력의 그 메모 줄과 같은 값이다.
    assert ("NOTE", note_id) in [
        (row.get("recordKind"), row.get("recordId")) for row in activity(client, opp_ids[0])
    ]
    # 다른 회사 상세에는 보이지 않는다. 보기 전용도 목록은 읽는다(상세 응답).
    assert facts_of(client, opp_ids[1]) == []
    assert rows() == [(fact["factKey"], FACT, "SHOWN", "park-lee")]


def test_one_line_memo_of_a_contact_can_be_the_source(dashboard_env):
    """Given 한 줄 메모가 있는 통화 / When 그 메모에서 나온 글을 올림 / Then 날짜는 접촉 날짜다."""
    client, opp_ids = dashboard_env
    outcome_id = contact_with_memo(client, opp_ids[0])
    (fact,) = saved(client, opp_ids[0], item(outcome_id, "설비를 한 대 더 들일 계획", "OUTCOME"))
    assert (fact["sourceRecordKind"], fact["sourceRecordId"]) == ("OUTCOME", outcome_id)
    assert fact["day"] == "2026-10-20"


def test_several_facts_are_saved_together_and_the_newest_is_first(fact_env):
    """한 요청의 여러 글은 함께 저장되고, 목록은 처음 올린 것이 최근인 것부터다."""
    client, opp_ids, note_id = fact_env
    saved(client, opp_ids[0], item(note_id, "사실 하나"), item(note_id, "사실 둘"))
    facts = saved(client, opp_ids[0], item(note_id, "사실 셋"))
    assert [fact["text"] for fact in facts] == ["사실 셋", "사실 둘", "사실 하나"]
    assert len({fact["factKey"] for fact in facts}) == 3


# ---------------------------------------------------------------------------
# 고치기 · 내리기 · 다시 올리기


def test_fixing_the_text_shows_the_new_text_and_keeps_both_rows(fact_env):
    """Given 올린 글 / When 다른 담당자가 글을 고쳐 저장 / Then 고친 글이 보이고 edited true,
    행은 두 줄이며 자리는 그대로다. 처음 글로 되돌리면 edited false다."""
    client, opp_ids, note_id = fact_env
    (first,) = saved(client, opp_ids[0], item(note_id))
    saved(client, opp_ids[0], item(note_id, "나중에 올린 다른 사실"))
    key = first["factKey"]
    facts = saved(client, opp_ids[0], item(note_id, FIXED, factKey=key), staff="kim-gwajang")
    fixed = facts[1]  # 나중에 올린 글이 여전히 앞이다
    assert (fixed["factKey"], fixed["text"], fixed["edited"]) == (key, FIXED, True)
    assert (fixed["staffKey"], fixed["staffName"]) == ("kim-gwajang", "검수 담당(품질·기술)")
    assert (fixed["sourceRecordId"], fixed["day"]) == (note_id, first["day"])
    assert [row for row in rows() if row[0] == key] == [
        (key, FACT, "SHOWN", "park-lee"),
        (key, FIXED, "SHOWN", "kim-gwajang"),
    ]
    back = saved(client, opp_ids[0], item(note_id, FACT, factKey=key))[1]
    assert (back["text"], back["edited"]) == (FACT, False)


def test_taking_down_removes_it_and_raising_again_brings_it_back(fact_env):
    """Given 올린 글 / When 내림 / Then 목록에서 빠진다. 다시 올리면 같은 번호로 돌아온다."""
    client, opp_ids, note_id = fact_env
    (fact,) = saved(client, opp_ids[0], item(note_id))
    key = fact["factKey"]
    assert saved(client, opp_ids[0], item(note_id, decision="HIDDEN", factKey=key)) == []
    assert facts_of(client, opp_ids[0]) == []
    (again,) = saved(client, opp_ids[0], item(note_id, FIXED, factKey=key))
    assert (again["factKey"], again["text"], again["edited"]) == (key, FIXED, True)
    assert [row[1:3] for row in rows()] == [(FACT, "SHOWN"), (FACT, "HIDDEN"), (FIXED, "SHOWN")]


def test_taken_down_text_can_be_raised_as_a_new_fact(fact_env):
    """내린 글과 같은 글을 새로 올리는 것은 받는다(올라 있는 글과 같을 때만 막는다)."""
    client, opp_ids, note_id = fact_env
    (fact,) = saved(client, opp_ids[0], item(note_id))
    saved(client, opp_ids[0], item(note_id, decision="HIDDEN", factKey=fact["factKey"]))
    (new,) = saved(client, opp_ids[0], item(note_id))
    assert new["factKey"] != fact["factKey"] and new["text"] == FACT


# ---------------------------------------------------------------------------
# 근거 기록


def test_wrong_source_is_400_and_nothing_is_saved(dashboard_env):
    """없는 번호·다른 회사 기록·취소한 메모·메모가 아닌 글·한 줄 메모 없는 접촉은 근거가 못 된다."""
    client, (a, b, *_rest) = dashboard_env
    own = note(client, a, MEMO)
    other_company = note(client, b, MEMO)
    research = note(client, a, "자료 조사 메모", kind="RESEARCH")
    without_memo = contact_with_memo(client, a, memo=None)
    cancelled = note(client, a, "잘못 적은 메모")
    cancel(client, a, cancelled)
    for source_id, kind in (
        ("note-missing", "NOTE"),
        ("outcome-missing", "OUTCOME"),
        (other_company, "NOTE"),
        (research, "NOTE"),
        (without_memo, "OUTCOME"),
        (cancelled, "NOTE"),
        (own, "OUTCOME"),  # 번호와 종류가 맞지 않음
    ):
        one_error(post(client, a, item(source_id, kind=kind)), "items[0].sourceRecordId")
    assert rows() == []


def test_cancelling_the_source_memo_drops_the_fact_from_the_list(fact_env):
    """Given 올린 글 / When 근거 메모를 잘못 입력으로 표시 / Then 목록에서 빠진다(행은 남는다).
    내리기는 여전히 받고, 올린 채로 두는 저장(고치기·다시 올리기)은 받지 않는다."""
    client, opp_ids, note_id = fact_env
    (fact,) = saved(client, opp_ids[0], item(note_id))
    key = fact["factKey"]
    cancel(client, opp_ids[0], note_id)
    assert facts_of(client, opp_ids[0]) == []
    assert len(rows()) == 1
    message = one_error(
        post(client, opp_ids[0], item(note_id, FIXED, factKey=key)), "items[0].sourceRecordId"
    )
    assert "잘못 입력" in message
    assert saved(client, opp_ids[0], item(note_id, decision="HIDDEN", factKey=key)) == []
    assert [row[2] for row in rows()] == ["SHOWN", "HIDDEN"]


def test_cancelling_the_source_contact_drops_the_fact_too(dashboard_env):
    client, opp_ids = dashboard_env
    outcome_id = contact_with_memo(client, opp_ids[0])
    saved(client, opp_ids[0], item(outcome_id, kind="OUTCOME"))
    cancel(client, opp_ids[0], outcome_id)
    assert facts_of(client, opp_ids[0]) == []


def test_source_cannot_be_changed_later(fact_env):
    client, opp_ids, note_id = fact_env
    other_note = note(client, opp_ids[0], "다른 메모")
    (fact,) = saved(client, opp_ids[0], item(note_id))
    message = one_error(
        post(client, opp_ids[0], item(other_note, FIXED, factKey=fact["factKey"])),
        "items[0].sourceRecordId",
    )
    assert message == "근거가 된 메모는 바꿀 수 없습니다."
    assert len(rows()) == 1


# ---------------------------------------------------------------------------
# 거부되는 요청


def test_new_fact_cannot_start_taken_down(fact_env):
    """올리지 않을 제안은 저장하지 않는다(화면에서 닫으면 된다)."""
    client, opp_ids, note_id = fact_env
    one_error(post(client, opp_ids[0], item(note_id, decision="HIDDEN")), "items[0].decision")
    assert rows() == []


def test_unknown_fact_key_or_another_companys_key_is_400(fact_env):
    client, (a, b, *_rest), note_id = fact_env
    (fact,) = saved(client, a, item(note_id))
    other_note = note(client, b, MEMO)
    one_error(post(client, a, item(note_id, FIXED, factKey="mfact-missing")), "items[0].factKey")
    one_error(post(client, b, item(other_note, FIXED, factKey=fact["factKey"])), "items[0].factKey")
    assert len(rows()) == 1


def test_same_fact_twice_in_one_request_is_400(fact_env):
    client, opp_ids, note_id = fact_env
    (fact,) = saved(client, opp_ids[0], item(note_id))
    key = fact["factKey"]
    response = post(
        client,
        opp_ids[0],
        item(note_id, FIXED, factKey=key),
        item(note_id, decision="HIDDEN", factKey=key),
    )
    assert one_error(response, "items[1].factKey") == "같은 글이 두 번 있습니다."
    assert len(rows()) == 1


def test_raising_the_same_text_from_the_same_memo_twice_is_400(fact_env):
    """단추가 두 번 눌려도 같은 글이 두 줄로 올라가지 않는다."""
    client, opp_ids, note_id = fact_env
    response = post(client, opp_ids[0], item(note_id), item(note_id, f" {FACT} "))
    assert one_error(response, "items[1].text") == "이미 올린 글입니다."
    assert rows() == []
    saved(client, opp_ids[0], item(note_id))
    assert one_error(post(client, opp_ids[0], item(note_id)), "items[0].text") == (
        "이미 올린 글입니다."
    )
    assert len(rows()) == 1


@pytest.mark.parametrize(
    "text", ["직통 010-0000-0000으로 연락 달라고 함", "견적은 sales@example.com으로 보내 달라고 함"]
)
def test_text_with_a_phone_or_email_is_400(fact_env, text):
    """기업 정보에 연락처를 올리지 않는다(접촉 한 줄 메모와 같은 규칙)."""
    client, opp_ids, note_id = fact_env
    message = one_error(post(client, opp_ids[0], item(note_id, text)), "items[0].text")
    assert message.startswith("연락처는 저장하지 않습니다")
    (fact,) = saved(client, opp_ids[0], item(note_id))
    # 고칠 때도 같다.
    one_error(
        post(client, opp_ids[0], item(note_id, text, factKey=fact["factKey"])), "items[0].text"
    )
    assert len(rows()) == 1


def test_text_must_be_within_the_memo_line_limit(fact_env):
    """글 상한은 설정(records.memoLineMaxLength)을 따른다. 빈 글도 받지 않는다."""
    client, opp_ids, note_id = fact_env
    set_memo_line_limit(12)
    for text in ("", "   ", "가" * 13):
        one_error(post(client, opp_ids[0], item(note_id, text)), "items[0].text")
    assert rows() == []
    (fact,) = saved(client, opp_ids[0], item(note_id, "가" * 12))
    assert len(fact["text"]) == 12


def test_one_wrong_item_saves_nothing(fact_env):
    """한 요청은 한 묶음이다: 하나라도 틀리면 맞는 항목도 저장하지 않는다."""
    client, opp_ids, note_id = fact_env
    response = post(client, opp_ids[0], item(note_id), item("note-missing", "다른 사실"))
    one_error(response, "items[1].sourceRecordId")
    assert rows() == [] and facts_of(client, opp_ids[0]) == []


@pytest.mark.parametrize(
    "body",
    [
        {},
        {"items": []},
        {"items": [item("note-x")] * (MAX_ITEMS + 1)},
        {"items": [item("note-x", decision="MAYBE")]},
        {"items": [item("note-x", kind="CHANGE")]},
        {"items": [{"sourceRecordKind": "NOTE", "sourceRecordId": "note-x", "decision": "SHOWN"}]},
        {"items": [item("note-x", quote="근거 구절은 받지 않는다")]},
        {"items": [item("note-x", factKey="")]},
        {"items": [item("note-x")], "evalId": "eval-x"},
    ],
)
def test_wrong_shape_is_400_and_nothing_is_saved(fact_env, body):
    client, opp_ids, _ = fact_env
    response = client.post(
        f"/api/v1/opportunities/{opp_ids[0]}/memo-facts",
        json=body,
        headers={"X-Staff-Key": "park-lee"},
    )
    assert response.status_code == 400, response.text
    assert rows() == []


@pytest.mark.parametrize("staff", ["viewer", "unknown", None])
def test_viewer_and_missing_key_cannot_raise(fact_env, staff):
    client, opp_ids, note_id = fact_env
    saved(client, opp_ids[0], item(note_id))
    response = client.post(
        f"/api/v1/opportunities/{opp_ids[0]}/memo-facts",
        json={"items": [item(note_id, "다른 사실")]},
        headers={"X-Staff-Key": staff} if staff else {},
    )
    assert response.status_code == 403, response.text
    assert len(rows()) == 1
    # 보기 전용도 목록은 읽을 수 있다(상세 응답).
    assert [fact["text"] for fact in facts_of(client, opp_ids[0])] == [FACT]


def test_unknown_opportunity_is_404(fact_env):
    client, _, note_id = fact_env
    assert post(client, "opp-missing", item(note_id)).status_code == 404
    assert rows() == []


# ---------------------------------------------------------------------------
# 점수·단계·기록에 영향 없음


def test_raising_fixing_and_taking_down_change_nothing_else(dashboard_env):
    """Given 통화 기록이 있는 회사 / When 글을 올리고·고치고·내림
    / Then 점수·평가 번호·세부 단계·큰 단계·카드·활동 이력이 앞뒤로 같고,
    재평가·메모·접촉·외부 전송 기록이 늘지 않는다."""
    client, opp_ids = dashboard_env
    opp_id = opp_ids[0]
    outcome_id = contact_with_memo(client, opp_id)
    note_id = note(client, opp_id, MEMO)
    before = detail(client, opp_id)
    before_card = card_of(client, opp_id)
    before_activity = activity(client, opp_id)
    before_counts = counts()
    first, second = saved(
        client, opp_id, item(note_id), item(outcome_id, "설비를 늘릴 계획", "OUTCOME")
    )[::-1]
    saved(client, opp_id, item(note_id, FIXED, factKey=first["factKey"]))
    saved(
        client,
        opp_id,
        item(outcome_id, second["text"], "OUTCOME", "HIDDEN", factKey=second["factKey"]),
    )
    after = detail(client, opp_id)
    assert [fact["text"] for fact in after["records"]["memoFacts"]] == [FIXED]
    before["records"].pop("memoFacts")
    after["records"].pop("memoFacts")
    assert after == before
    assert after["scores"] is not None and after["records"]["salesStep"]["code"] is not None
    assert card_of(client, opp_id) == before_card
    assert activity(client, opp_id) == before_activity
    assert counts() == before_counts
    assert len(rows()) == 4


# ---------------------------------------------------------------------------
# 이전 파일(rec_023)


def _tables(db: Path) -> set[str]:
    with sqlite3.connect(db) as con:
        return {row[0] for row in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}


def _columns(db: Path, table: str) -> set[str]:
    with sqlite3.connect(db) as con:
        return {row[1] for row in con.execute(f"PRAGMA table_info({table})")}


def _indexes(db: Path, table: str) -> set[str]:
    with sqlite3.connect(db) as con:
        return {
            row[1] for row in con.execute(f"PRAGMA index_list({table})") if row[3] == "c"
        }  # 우리가 만든 색인만(기본 키 색인 제외)


def test_migration_adds_the_table_and_can_be_undone_and_redone(tmp_path: Path) -> None:
    """Given 올린 글 표가 없는 옛 DB(rec_022) / When 최신으로 올림 → 되돌림 → 다시 올림
    / Then 표가 생겼다 없어졌다 다시 생기고, 다른 표는 그대로다."""
    db = tmp_path / "old.db"
    command.upgrade(alembic_config(db), BEFORE)
    before = _tables(db)
    assert "rec_memo_fact" not in before
    assert upgrade_to_head(db) == [HEAD]
    assert _tables(db) == before | {"rec_memo_fact"} | LATER_TABLES
    assert _columns(db, "rec_memo_fact") == {
        "fact_row_id",
        "fact_key",
        "opp_id",
        "text",
        "source_record_kind",
        "source_record_id",
        "decision",
        "staff_key",
        "created_at",
        "created_by",
        "session_ref",
        "dataset_kind",
        "is_virtual",
    }
    assert _indexes(db, "rec_memo_fact") == {"ix_rec_memo_fact_fact_key", "ix_rec_memo_fact_opp_id"}
    assert downgrade(db, BEFORE) == [BEFORE]
    assert _tables(db) == before
    assert upgrade_to_head(db) == [HEAD]
    assert upgrade_to_head(db) == [HEAD]  # 다시 올려도 그대로
    assert current_revisions(db) == [HEAD]
    assert _tables(db) == before | {"rec_memo_fact"} | LATER_TABLES
