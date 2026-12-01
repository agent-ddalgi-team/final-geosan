"""통화로 알아낸 것을 담당자 확인 뒤 기업 정보에 올리기(#997, 계약 C1, PM 결정 2026-11-29).

담당자가 통화·메일·대면에서 고른 꼬리 질문 답("알아낸 것")을 자동으로 올리지 않는다(들은 말은
틀리거나 바뀔 수 있다). 담당자가 "올리기"로 확인한 것만 기업 상세의 근거로 보이게 하려고, 답마다
올림(SHOWN)·올리지 않음(HIDDEN) 결정을 새 행으로 남긴다. 올린 것은 [고치기]로 다른 보기로 바꿀 수
있다(고친 값도 같은 행에 둔다).

지키는 것:
- 통화 기록의 답(rec_outcome_answer)은 고치지 않는다. 결정·고친 값은 rec_learned_fact에 덧붙이기만.
- 고침은 기업 정보에 보이는 값만 바꾼다. 세부 단계·큰 단계·점수·알아낸 것(known) 계산·영업 코치
  입력·영업 분석은 통화 기록의 답 그대로다.
- 저장만 한다: AI·외부 호출 없음, 다시 평가하지 않음, 활동 이력(변경 기록)에 남기지 않음.
- 이 목록·결정을 외부 AI·엑셀·질문 목록으로 내보내지 않는다.
"""

from __future__ import annotations

from collections.abc import Iterable
from typing import Annotated

from fastapi import APIRouter, Path
from pydantic import Field
from sqlalchemy import literal_column, select
from sqlalchemy.orm import Session

from geosan.api.deps import SessionDep, StaffDep, runtime_for
from geosan.api.routes.records import sales_questions, sales_step_state
from geosan.api.sales_step import KnownAnswer
from geosan.api.schemas import Envelope, LearnedFactView, Meta, _ApiModel, _RequestModel
from geosan.config.errors import AppError, FieldError, InputError, NotFoundError
from geosan.config.sales_questions import ALL_STEPS, SalesQuestion, SalesQuestions
from geosan.opportunity.models import Opportunity
from geosan.records.models import LearnedFact
from geosan.rules.codes import LearnedFactDecision
from geosan.storage.base import new_id, utcnow

router = APIRouter()

# 한 요청에 담을 수 있는 결정 수(계약 C1 "decisions 1~20개").
MAX_DECISIONS = 20


class LearnedFactDecisionInput(_RequestModel):
    """결정 하나. answerId는 언제나 통화에서 들은 답이다(고친 값이 아니다)."""

    question_id: str = Field(min_length=1, max_length=40)
    answer_id: str = Field(min_length=1, max_length=40)
    decision: LearnedFactDecision
    # [고치기]: 들은 답은 그대로 두고 기업 정보에는 이 보기로 보인다. 없으면 들은 답 그대로.
    corrected_answer_id: str | None = Field(default=None, min_length=1, max_length=40)


class LearnedFactsRequest(_RequestModel):
    decisions: list[LearnedFactDecisionInput] = Field(min_length=1, max_length=MAX_DECISIONS)


class LearnedFactsData(_ApiModel):
    learned_facts: list[LearnedFactView]


def is_learnable(question: SalesQuestion) -> bool:
    """기업 정보에 올릴 수 있는 질문인가: 단계별 사실 질문만.

    접촉마다 묻는 질문(step ALL)과 회사 값에서 보기를 가져오는 확인 질문(choices — 공정·산업·
    소재는 확정 값으로 따로 저장된다)은 대상이 아니다.
    """
    return question.step != ALL_STEPS and not question.choices


def _latest_rows(session: Session, opp_id: str) -> dict[tuple[str, str], LearnedFact]:
    """(질문, 들은 답)마다 마지막으로 저장한 행. 검토사항 체크와 같이 저장 순서(rowid)로 가린다."""
    rows = session.scalars(
        select(LearnedFact).where(LearnedFact.opp_id == opp_id).order_by(literal_column("rowid"))
    )
    return {(row.question_id, row.answer_id): row for row in rows}


def learned_fact_views(
    session: Session, opp_id: str, known: Iterable[KnownAnswer], questions: SalesQuestions
) -> list[LearnedFactView]:
    """알아낸 것(known, 질문 파일 순서) 가운데 대상 질문의 답과 그 결정을 한 줄씩 만든다.

    질문 파일에서 사라진 질문·보기의 답은 싣지 않는다. 고친 보기가 파일에서 사라졌으면 그 줄은
    결정 전으로 돌려 들은 답으로 다시 확인받게 한다.
    """
    latest = _latest_rows(session, opp_id)
    names = {entry.key: entry.display_name for entry in runtime_for(session).app_settings.staff}
    views: list[LearnedFactView] = []
    for item in known:
        question = questions.question(item.question_id)
        if question is None or not is_learnable(question):
            continue
        heard = question.option(item.answer_id)
        if heard is None:
            continue
        row = latest.get((item.question_id, item.answer_id))
        fixed = None
        if row is not None and row.corrected_answer_id:
            fixed = question.option(row.corrected_answer_id)
            if fixed is None or row.decision != LearnedFactDecision.SHOWN:
                row, fixed = None, None
        shown = fixed or heard
        views.append(
            LearnedFactView(
                question_id=question.id,
                question=question.text,
                keyword=question.coach.keyword if question.coach else None,
                answer_id=shown.id,
                answer=shown.label,
                corrected=fixed is not None,
                heard_answer_id=heard.id,
                heard_answer=heard.label,
                day=item.at,
                method=item.method,
                record_id=item.outcome_id,
                staff_key=item.by,
                staff_name=names.get(item.by),
                decision=row.decision if row else None,
                decided_at=row.created_at if row else None,
                decided_by=row.staff_key if row else None,
            )
        )
    return views


def learned_facts_for(
    session: Session, opp_id: str, known: Iterable[KnownAnswer]
) -> list[LearnedFactView]:
    """상세 응답용. 알아낸 것이 없으면 질문 파일을 읽지 않고 빈 목록을 준다."""
    known = list(known)
    if not known:
        return []
    return learned_fact_views(session, opp_id, known, sales_questions(session))


def _item_error(
    item: LearnedFactDecisionInput, questions: SalesQuestions, seen: set[str]
) -> tuple[str, str] | None:
    """결정 하나의 (틀린 칸, 이유). 맞으면 None."""
    question = questions.question(item.question_id)
    if question is None:
        return "questionId", "질문 목록에 없는 질문입니다. 화면을 새로고침해 주세요."
    if not is_learnable(question):
        return "questionId", "기업 정보에 올릴 수 있는 질문이 아닙니다."
    if item.question_id in seen:
        return "questionId", "같은 질문이 두 번 있습니다."
    if question.option(item.answer_id) is None:
        return "answerId", "질문 목록에 없는 선택 항목입니다. 화면을 새로고침해 주세요."
    if item.corrected_answer_id is None:
        return None
    if item.decision != LearnedFactDecision.SHOWN:
        return "correctedAnswerId", "고친 값은 올릴 때만 함께 저장할 수 있습니다."
    if question.option(item.corrected_answer_id) is None:
        return "correctedAnswerId", "해당 질문에 없는 선택 항목입니다. 화면을 새로고침해 주세요."
    if item.corrected_answer_id == item.answer_id:
        return "correctedAnswerId", "들은 답과 같은 보기입니다. 고칠 것이 없습니다."
    return None


def _field_errors(body: LearnedFactsRequest, questions: SalesQuestions) -> list[FieldError]:
    errors: list[FieldError] = []
    seen: set[str] = set()
    for index, item in enumerate(body.decisions):
        found = _item_error(item, questions, seen)
        seen.add(item.question_id)
        if found is not None:
            errors.append(FieldError(path=f"decisions[{index}].{found[0]}", message=found[1]))
    return errors


@router.post("/opportunities/{oppId}/learned-facts", response_model=Envelope[LearnedFactsData])
def save_learned_facts(
    opp_id: Annotated[str, Path(alias="oppId")],
    body: LearnedFactsRequest,
    session: SessionDep,
    staff: StaffDep,
):
    """알아낸 것을 기업 정보에 올릴지 정한다. 결정마다 새 행, 한 요청은 한 트랜잭션이다."""
    connection = session.connection()
    if not connection.connection.driver_connection.in_transaction:
        connection.exec_driver_sql("BEGIN IMMEDIATE")
    opportunity = session.get(Opportunity, opp_id)
    if opportunity is None:
        raise NotFoundError("확인 사항을 반영할 영업 기회를 찾을 수 없습니다.")
    questions = sales_questions(session)
    errors = _field_errors(body, questions)
    if errors:
        raise InputError("올릴 수 없는 항목이 있습니다.", fields=errors)
    # 요청의 answerId(들은 답)가 지금 알아낸 것과 같은지 잠금 안에서 본다.
    known = sales_step_state(session, opp_id, status=None, questions=questions).known
    heard_now = {item.question_id: item.answer_id for item in known}
    if any(heard_now.get(item.question_id) != item.answer_id for item in body.decisions):
        raise AppError(
            "그 사이 이 회사의 답이 바뀌었습니다.",
            "화면을 새로고침한 뒤 최신 추출 정보를 확인해 주세요.",
            status=409,
            kind="STALE_VALUE",
        )
    now = utcnow()
    for item in body.decisions:
        session.add(
            LearnedFact(
                fact_id=new_id("fact"),
                opp_id=opp_id,
                question_id=item.question_id,
                answer_id=item.answer_id,
                decision=item.decision.value,
                corrected_answer_id=item.corrected_answer_id,
                staff_key=staff,
                created_at=now,
                created_by=staff,
                dataset_kind=opportunity.dataset_kind,
                is_virtual=opportunity.is_virtual,
            )
        )
    session.flush()
    return Envelope[LearnedFactsData](
        data=LearnedFactsData(learned_facts=learned_fact_views(session, opp_id, known, questions)),
        meta=Meta(
            updated_at=now,
            dataset_kind=opportunity.dataset_kind,
            has_virtual_data=opportunity.is_virtual,
        ),
    )
