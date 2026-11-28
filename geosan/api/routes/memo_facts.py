"""메모 글에서 AI가 뽑은 사실을 담당자 확인 뒤 기업 정보에 올리기(#997 2단계, 계약 C1).

PM 결정 2026-11-29: 담당자가 메모에 글로 적은 내용도 근거로 올린다. AI는 담당자가 [AI가 메모 읽기]를
눌렀을 때만 사실을 뽑고(메모 읽기 응답의 FACT 제안 — 저장하지 않는다), 그 가운데 담당자가 [올리기]로
확인한 글만 여기서 저장한다. 올린 글은 [고치기](글 고쳐 쓰기)·[내리기]·다시 올리기가 된다.

지키는 것:
- 메모 글(rec_note·rec_outcome)은 고치지 않는다. 올린 글·결정은 rec_memo_fact에 덧붙이기만.
- 저장만 한다: AI·외부 호출 없음, 다시 평가하지 않음, 활동 이력(변경 기록)에 남기지 않음.
  점수·세부 단계·큰 단계는 바꾸지 않는다.
- 전화번호·이메일이 든 글은 받지 않는다(기업 정보에 연락처를 올리지 않는다).
- 메모에서 온 글이라 영업 메모와 같은 취급이다: 검색·엑셀·질문 목록·사례 파일로 내보내지 않고
  외부 AI로 새로 보내지 않는다.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, Path
from pydantic import Field
from sqlalchemy import literal_column, select
from sqlalchemy.orm import Session

from geosan.api.deps import SessionDep, StaffDep, runtime_for
from geosan.api.sales_step import contact_day
from geosan.api.schemas import Envelope, MemoFactView, Meta, _ApiModel, _RequestModel
from geosan.config.errors import FieldError, InputError, NotFoundError
from geosan.config.sales_questions import KST
from geosan.config.validators import scan_contacts
from geosan.opportunity.models import Opportunity
from geosan.records.models import MemoFact, Note, Outcome
from geosan.rules.codes import LearnedFactDecision
from geosan.storage.base import new_id, utcnow

router = APIRouter()

# 한 요청에 담을 수 있는 항목 수(계약 C1 "items 1~10개").
MAX_ITEMS = 10
NOTE = "NOTE"


class MemoFactInput(_RequestModel):
    """올릴 글 하나. factKey가 없으면 새로 올리기, 있으면 올린 것을 고치기·내리기·다시 올리기."""

    fact_key: str | None = Field(default=None, min_length=1, max_length=40)
    # 길이 상한은 설정(records.memoLineMaxLength)이라 저장할 때 검사한다.
    text: str
    # 근거가 된 메모: 활동 이력 줄의 recordKind·recordId와 같은 값(메모 읽기 요청과 같다).
    source_record_kind: Literal["NOTE", "OUTCOME"]
    source_record_id: str = Field(min_length=1, max_length=40)
    decision: LearnedFactDecision


class MemoFactsRequest(_RequestModel):
    items: list[MemoFactInput] = Field(min_length=1, max_length=MAX_ITEMS)


class MemoFactsData(_ApiModel):
    memo_facts: list[MemoFactView]


def _source_row(session: Session, opp_id: str, kind: str, record_id: str) -> Note | Outcome | None:
    """그 회사의 메모 글이 있는 기록(종류 MEMO인 메모 또는 한 줄 메모가 있는 접촉). 아니면 None.

    메모 읽기가 읽는 글과 같은 조건이다. 취소 여부는 여기서 보지 않는다(호출한 쪽이 가린다).
    """
    row = session.get(Note if kind == NOTE else Outcome, record_id)
    if row is None or row.opp_id != opp_id:
        return None
    if kind == NOTE:
        text = row.text if row.kind == "MEMO" else None
    else:
        text = row.memo
    return row if text and text.strip() else None


def _source_day(row: Note | Outcome) -> date:
    """근거 기록의 날짜: 접촉이면 접촉 날짜(없으면 저장한 날), 메모면 저장한 날(한국 날짜)."""
    if isinstance(row, Outcome):
        return contact_day(row)
    return row.created_at.astimezone(KST).date()


def _groups(session: Session, opp_id: str) -> dict[str, list[MemoFact]]:
    """사실(fact_key)마다 저장한 행들(저장 순서). 첫 행이 처음 올린 글, 끝 행이 현재 값이다."""
    rows = session.scalars(
        select(MemoFact).where(MemoFact.opp_id == opp_id).order_by(literal_column("rowid"))
    )
    groups: dict[str, list[MemoFact]] = {}
    for row in rows:
        groups.setdefault(row.fact_key, []).append(row)
    return groups


def _is_shown(rows: list[MemoFact]) -> bool:
    return rows[-1].decision == LearnedFactDecision.SHOWN


def memo_fact_views(session: Session, opp_id: str) -> list[MemoFactView]:
    """지금 올라 있는 사실만, 처음 올린 것이 최근인 것부터.

    내린 사실과, 근거 기록이 취소된(잘못 입력으로 표시된) 사실은 싣지 않는다(행은 남는다).
    """
    groups = _groups(session, opp_id)
    if not groups:
        return []
    names = {entry.key: entry.display_name for entry in runtime_for(session).app_settings.staff}
    views: list[MemoFactView] = []
    for rows in reversed(groups.values()):
        first, last = rows[0], rows[-1]
        if not _is_shown(rows):
            continue
        source = _source_row(session, opp_id, first.source_record_kind, first.source_record_id)
        if source is None or source.cancelled_at is not None:
            continue
        views.append(
            MemoFactView(
                fact_key=first.fact_key,
                text=last.text,
                source_record_kind=first.source_record_kind,
                source_record_id=first.source_record_id,
                day=_source_day(source),
                edited=last.text != first.text,
                staff_key=last.staff_key,
                staff_name=names.get(last.staff_key),
                decided_at=last.created_at,
            )
        )
    return views


def _text_error(text: str, limit: int) -> str | None:
    """올릴 글(앞뒤 빈칸을 뗀 것)의 틀린 이유. 맞으면 None."""
    if not text:
        return "올릴 글을 적어 주세요."
    if len(text) > limit:
        return f"올릴 글은 {limit}자까지입니다."
    found = scan_contacts({"text": text})
    # 접촉 한 줄 메모와 같은 규칙: 전화번호·이메일은 저장하지 않는다.
    return found[0].message if found else None


def _source_error(session: Session, opp_id: str, item: MemoFactInput) -> str | None:
    """새로 올리거나 다시 올릴 글의 근거 기록이 틀린 이유. 맞으면 None."""
    source = _source_row(session, opp_id, item.source_record_kind, item.source_record_id)
    if source is None:
        return "이 회사의 메모 글이 있는 기록이 아닙니다. 화면을 새로 고쳐 주세요."
    if source.cancelled_at is not None:
        return "잘못 입력으로 표시한 기록의 글은 올릴 수 없습니다."
    return None


def _item_error(
    session: Session,
    opp_id: str,
    item: MemoFactInput,
    text: str,
    limit: int,
    groups: dict[str, list[MemoFact]],
    taken: set[tuple[str, str, str]],
    seen_keys: set[str],
) -> tuple[str, str] | None:
    """항목 하나의 (틀린 칸, 이유). 맞으면 None.

    taken은 지금 올라 있는 글과 이 요청의 앞 항목이 새로 올리는 글의 (근거 종류, 근거 번호, 글)이다.
    """
    shown = item.decision == LearnedFactDecision.SHOWN
    if item.fact_key is None:
        if not shown:
            return "decision", "새로 올릴 때는 올리기만 할 수 있습니다."
        reason = _source_error(session, opp_id, item)
        if reason is not None:
            return "sourceRecordId", reason
    else:
        rows = groups.get(item.fact_key)
        if rows is None:
            return "factKey", "이 회사에 올린 적 없는 글입니다. 화면을 새로 고쳐 주세요."
        if item.fact_key in seen_keys:
            return "factKey", "같은 글이 두 번 있습니다."
        first = rows[0]
        if (item.source_record_kind, item.source_record_id) != (
            first.source_record_kind,
            first.source_record_id,
        ):
            return "sourceRecordId", "근거가 된 메모는 바꿀 수 없습니다."
        # 내리기는 근거가 취소된 뒤에도 받는다. 올린 채로 두는 저장(고치기·다시 올리기)만 막는다.
        reason = _source_error(session, opp_id, item) if shown else None
        if reason is not None:
            return "sourceRecordId", reason
    reason = _text_error(text, limit)
    if reason is not None:
        return "text", reason
    if item.fact_key is None and (item.source_record_kind, item.source_record_id, text) in taken:
        return "text", "이미 올린 글입니다."
    return None


@router.post("/opportunities/{oppId}/memo-facts", response_model=Envelope[MemoFactsData])
def save_memo_facts(
    opp_id: Annotated[str, Path(alias="oppId")],
    body: MemoFactsRequest,
    session: SessionDep,
    staff: StaffDep,
):
    """메모에서 뽑은 사실을 올리고·고치고·내린다. 항목마다 새 행, 한 요청은 한 트랜잭션이다."""
    connection = session.connection()
    if not connection.connection.driver_connection.in_transaction:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
    opportunity = session.get(Opportunity, opp_id)
    if opportunity is None:
        raise NotFoundError("글을 올릴 기회가 없습니다.")
    limit = runtime_for(session).app_settings.records.memo_line_max_length
    groups = _groups(session, opp_id)
    taken = {
        (rows[0].source_record_kind, rows[0].source_record_id, rows[-1].text)
        for rows in groups.values()
        if _is_shown(rows)
    }
    seen_keys: set[str] = set()
    texts = [item.text.strip() for item in body.items]
    errors: list[FieldError] = []
    for index, (item, text) in enumerate(zip(body.items, texts, strict=True)):
        found = _item_error(session, opp_id, item, text, limit, groups, taken, seen_keys)
        if item.fact_key is None:
            taken.add((item.source_record_kind, item.source_record_id, text))
        else:
            seen_keys.add(item.fact_key)
        if found is not None:
            errors.append(FieldError(path=f"items[{index}].{found[0]}", message=found[1]))
    if errors:
        raise InputError("올릴 수 없는 항목이 있습니다.", fields=errors)
    now = utcnow()
    for item, text in zip(body.items, texts, strict=True):
        session.add(
            MemoFact(
                fact_row_id=new_id("mfrow"),
                fact_key=item.fact_key or new_id("mfact"),
                opp_id=opp_id,
                text=text,
                source_record_kind=item.source_record_kind,
                source_record_id=item.source_record_id,
                decision=item.decision.value,
                staff_key=staff,
                created_at=now,
                created_by=staff,
                dataset_kind=opportunity.dataset_kind,
                is_virtual=opportunity.is_virtual,
            )
        )
    session.flush()
    return Envelope[MemoFactsData](
        data=MemoFactsData(memo_facts=memo_fact_views(session, opp_id)),
        meta=Meta(
            updated_at=now,
            dataset_kind=opportunity.dataset_kind,
            has_virtual_data=opportunity.is_virtual,
        ),
    )
