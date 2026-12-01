"""목록 구성과 상세 영역의 등록 지점. 원래 순위와 최신 평가 내용을 따로 읽는다."""

import re
from collections import Counter
from collections.abc import Callable
from dataclasses import dataclass
from datetime import timedelta
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, BackgroundTasks, Path, Query, Request, Response
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from geosan.api.annual_revenue import local_financials_for
from geosan.api.auto_research import continue_queue_today
from geosan.api.check_points import card_check_points, shown_blocker_text
from geosan.api.deps import SessionDep, runtime_for
from geosan.api.ingest_views import (
    candidate_order,
    collected_evaluations,
    discovery_fields,
    latest_ingest,
    recent_order,
    research_state,
)
from geosan.api.preferences import (
    active_approvals,
    combo_of,
    company_traits,
    preference_settings,
)
from geosan.api.process_catalog import load_process_catalog
from geosan.api.routes.learned_facts import learned_facts_for
from geosan.api.routes.memo_facts import memo_fact_views
from geosan.api.routes.records import (
    bookmark_view,
    contact_counts,
    last_contact_at,
    latest_bookmark,
    latest_opinion,
    latest_outcome,
    opinion_view,
    outcome_view,
    review_items_for_detail,
    sales_step_state,
)
from geosan.api.sales_step import SalesStepState
from geosan.api.schemas import (
    AdviceLine,
    ApprovalEligibility,
    Blocker,
    BucketCounts,
    CallPrepNote,
    CardContactByMethod,
    CardOutcome,
    CardRecords,
    DetailHeader,
    DetailMap,
    DetailMapPoint,
    DetailRecords,
    EvidenceView,
    HandoffNote,
    IndustryCount,
    KnownSalesAnswer,
    Meta,
    OpportunityCard,
    OpportunityDetail,
    OpportunityDetailEnvelope,
    OpportunityListEnvelope,
    OutcomeStatus,
    PreferenceAdjust,
    ProcessCount,
    ProcessLinkView,
    Question,
    RankAdjust,
    Reasons,
    RegionCount,
    RequirementCheckView,
    SalesStepView,
    ScoreItemView,
    Scores,
    ScoreState,
)
from geosan.api.score_change import score_change
from geosan.capability.queries import get_process
from geosan.config.app_settings import ResearchSettings
from geosan.config.errors import AppError, InputError, NotFoundError, RunFailedError
from geosan.config.sales_questions import KST
from geosan.dashboard.contact_order import (
    BUCKETS,
    EVIDENCE_READY,
    AdjustRule,
    CompanyState,
    adjustment_for,
    assign_bucket,
    closed_results,
    contact_order_key,
)
from geosan.dashboard.preference import first_match, keep_explore_slot, preferred_level
from geosan.dashboard.queries import bookmarked_opp_ids
from geosan.dashboard.sales_analysis import (
    LINK_CONFIRMED,
    load_company_records,
    process_display_name,
)
from geosan.evaluation.inputs import has_ai_pending_inputs
from geosan.evaluation.ledger import (
    latest_confirmed_evaluation,
    latest_confirmed_evaluations,
    latest_full_batch,
)
from geosan.evaluation.models import (
    EvaluationBatch,
    EvaluationRun,
    ItemJudgment,
    JudgmentEvidence,
    ReadinessCheck,
    RequirementCheck,
)
from geosan.evidence.contacts import mask_text
from geosan.evidence.homepage import unofficial_page_kind
from geosan.evidence.models import Evidence
from geosan.evidence.queries import list_evidence
from geosan.opportunity.factory_csv import address_city
from geosan.opportunity.geo_store import customer_distances, stored_point
from geosan.opportunity.models import Customer, Interaction, Opportunity, OppProcessLink
from geosan.opportunity.queries import closed_homepage_reason
from geosan.questions.models import ConfirmationQuestion, QuestionOpportunityLink
from geosan.records.models import Note, Outcome, ReviewOpinion
from geosan.rules.codes import LostReasonCode, NoteKind, ProcessCode, SecurityGrade
from geosan.storage.base import utcnow

router = APIRouter()
list_filters: list[Callable] = []
# 목록이 받는 `filter` 값. 값을 더하는 부품이 여기에 등록하고 처리 함수는 list_filters에 더한다.
# 여기에 없는 값은 입력 오류다(거르기 함수가 있어도, 평가 자료가 없을 때도 같다).
supported_filters: set[str] = set()
# 목록의 `opinion` 조건(#356): 최신 검토 의견 세 값 + NONE(의견을 아직 고르지 않은 기회).
OpinionFilter = Literal["WORTH_REVIEW", "NEED_CHECK", "NOT_TARGET", "NONE"]


@dataclass
class DetailContext:
    session: Session
    opportunity: Opportunity
    customer: Customer
    evaluation: EvaluationRun | None
    batch: EvaluationBatch | None


def _relation_note(context: DetailContext) -> str | None:
    """고객의 현재 허용 요약을 표시한다. 기회 평가용 이력 조회와는 분리한다(BR2.7)."""
    summaries = context.session.scalars(
        select(Interaction.allowed_summary)
        .where(
            Interaction.customer_id == context.customer.customer_id,
            Interaction.dataset_kind == context.opportunity.dataset_kind,
            Interaction.superseded_at.is_(None),
            Interaction.security_grade != "FORBIDDEN",
        )
        .order_by(
            Interaction.occurred_at.desc().nulls_last(),
            Interaction.created_at.desc(),
            Interaction.interaction_id.desc(),
        )
    )
    for summary in summaries:
        if summary and summary.strip():
            # 화면의 기존 관계 상태 쉬운 말과 같은 표현을 쓴다.
            label = {
                "NEW_CONFIRMED": "신규",
                "EXISTING_CONFIRMED": "기존",
                "UNCONFIRMED": "확인 전",
            }[context.customer.relation_status]
            return f"{label} ({summary.strip()})"
    return None


_URL = re.compile(r"https?://[^\s)\]>\"']+")


def _homepage_url(context: DetailContext) -> str | None:
    """조사한 회사는 저장 결과를 쓰고, 조사 전 회사만 근거 출처에서 주소를 찾는다."""
    if context.customer.homepage_status is not None:
        return context.customer.homepage_url
    rows = context.session.scalars(
        select(Evidence.source_ref).where(
            Evidence.opp_id == context.opportunity.opp_id,
            Evidence.security_grade != "FORBIDDEN",
        )
    )
    roots: dict[str, int] = {}
    for source_ref in rows:
        for url in _URL.findall(source_ref or ""):
            parts = urlsplit(url)
            if parts.scheme and parts.netloc:
                root = f"{parts.scheme}://{parts.netloc}/"
                roots[root] = roots.get(root, 0) + 1
    if not roots:
        return None
    return max(sorted(roots), key=roots.get)


def _score_state(run: EvaluationRun | None, *, ai_pending: bool = False) -> ScoreState:
    """#262 저장 연결 전, #263에서 허용한 기존 분류·점수 기반 표시 상태(C1).

    ai_pending: 현재 점수 입력에 AI 제안(확인 전)이 있으면 점수를 흐리게 보인다(#286).
    """
    if run is None or run.score_s is None:
        return "NONE"
    if ai_pending or run.classification_code in {"FILTER_PENDING", "OPS_PENDING"}:
        return "PENDING"
    return "CONFIRMED"


def _suggest_research_again(context: DetailContext, research: ResearchSettings) -> bool:
    """#677: AI가 조사한 지 설정 일수보다 오래 지난 관심 회사에만 다시 조사를 제안한다.

    알리기만 한다. 조사는 담당자가 [다시 조사]를 누를 때만 돈다. 설정이 0이면 제안하지 않는다.
    """
    customer = context.customer
    days = research.suggest_again_after_days
    if days <= 0 or customer.researched_at is None or customer.research_source != "AI":
        return False
    if utcnow() - customer.researched_at <= timedelta(days=days):
        return False
    bookmark = latest_bookmark(context.session, context.opportunity.opp_id)
    return bookmark is not None and bookmark.active


def _map(context: DetailContext) -> dict:
    """#803 상세 작은 지도: 설정 거산 좌표와 저장된 공공좌표만.

    네이버 실시간 보완 좌표는 싣지 않는다(#222). 좌표가 하나라도 없거나 가상 사례·공개 등급이
    아닌 회사면 null이다(`stored_point`가 같은 규칙으로 거른다).
    """
    settings = runtime_for(context.session).app_settings
    point = None if context.opportunity.is_virtual else stored_point(context.customer)
    if point is None or settings.geosan.lat is None or settings.geosan.lng is None:
        return {"map": None}
    return {
        "map": DetailMap(
            center=DetailMapPoint(lat=settings.geosan.lat, lng=settings.geosan.lng),
            company=DetailMapPoint(lat=point.lat, lng=point.lng),
        )
    }


def _header(context: DetailContext) -> dict:
    distances = customer_distances(
        context.session,
        [context.customer],
        {context.customer.customer_id: context.opportunity.opp_id},
        runtime_for(context.session).app_settings,
    )
    opportunity, customer, run = context.opportunity, context.customer, context.evaluation
    research = runtime_for(context.session).app_settings.research
    return {
        "header": DetailHeader(
            score_state=_score_state(
                run, ai_pending=has_ai_pending_inputs(context.session, opportunity.opp_id)
            ),
            research_state=research_state(
                customer,
                latest_ingest(context.session, opportunity.dataset_kind),
                scored=run is not None and run.score_s is not None,
            ),
            relation_confirmed_at=customer.relation_confirmed_at,
            # #265의 승인된 C6 열이 생기기 전 사례 파일 자료에는 담당자가 없다.
            relation_confirmed_by=getattr(customer, "relation_confirmed_by", None),
            industries=customer.industries or [],
            industries_source=customer.industries_source,
            address=customer.address or "",
            distance_km=distances[customer.customer_id],
            main_phone=customer.main_phone,
            main_phone_source=customer.main_phone_source,
            main_phone_source_url=customer.main_phone_source_url,
            main_phone_confirmed_at=customer.main_phone_confirmed_at,
            main_phone_confirmed_by=customer.main_phone_confirmed_by,
            representative_name=customer.representative_name,
            representative_name_source=customer.representative_name_source,
            summary_line=customer.summary_line,
            highlights=customer.highlights or [],
            researched_at=customer.researched_at,
            research_source=customer.research_source,
            research_stale=(
                customer.researched_at is not None
                and utcnow() - customer.researched_at > timedelta(days=research.stale_after_days)
            ),
            research_suggest_again=_suggest_research_again(context, research),
            title=f"{customer.name} · {opportunity.item}",
            customer_name=customer.name,
            opportunity_item=opportunity.item,
            relation_status=customer.relation_status,
            relation_note=_relation_note(context),
            purpose=opportunity.purpose,
            owner=opportunity.owner,
            classification_code=run.classification_code if run else "NOT_EVALUATED",
            core_evidence_recheck=run.core_evidence_recheck_flag if run else False,
            score_display=run.score_display if run else "--",
            is_virtual=run.is_virtual if run else opportunity.is_virtual,
            dataset_kind=run.dataset_kind if run else opportunity.dataset_kind,
            is_recontact=False,
            homepage_url=_homepage_url(context),
            homepage_status=customer.homepage_status,
            homepage_confidence=customer.homepage_confidence,
            homepage_source=customer.homepage_source,
            homepage_page_kind=unofficial_page_kind(
                customer.homepage_status, customer.homepage_source, customer.homepage_reason
            ),
            homepage_closed_reason=closed_homepage_reason(
                customer.homepage_status, customer.homepage_reason
            ),
            **discovery_fields(customer),
        )
    }


def _reasons(context: DetailContext) -> dict:
    session, opportunity, run = context.session, context.opportunity, context.evaluation
    questions = []
    links = session.scalars(
        select(QuestionOpportunityLink)
        .where(QuestionOpportunityLink.opp_id == opportunity.opp_id)
        .order_by(QuestionOpportunityLink.question_id)
    )
    for link in links:
        row = session.get(ConfirmationQuestion, link.question_id)
        if row is None:
            raise RunFailedError("확인 질문의 연결을 확인해 주세요.")
        questions.append(
            Question(
                question_id=row.question_id,
                text=row.question_text,
                target_kind=row.target_kind,
                target_id=row.target_id,
                current_value=row.current_value,
                effect_if_answered=link.effect_if_answered,
                status=row.status,
                reply_text=row.reply_text,
                replied_at=row.replied_at.isoformat() if row.replied_at else None,
                replied_by=row.replied_by,
                linked_opp_ids=list(
                    session.scalars(
                        select(QuestionOpportunityLink.opp_id)
                        .where(QuestionOpportunityLink.question_id == row.question_id)
                        .order_by(QuestionOpportunityLink.opp_id)
                    )
                ),
                is_user_added=row.is_user_added,
            )
        )
    return {
        "reasons": Reasons(
            reason=run.reason if run else "아직 평가하지 않았습니다.",
            next_action=run.next_action if run else "평가 후 추천 근거를 확인해 주세요.",
            questions=questions,
        )
    }


def _requirements(context: DetailContext) -> dict:
    session, run = context.session, context.evaluation
    views = []
    if run:
        definitions = {row["reqId"]: row for row in run.input_snapshot["requirements"]}
        qualifications = {
            row["qualId"]: row for row in run.input_snapshot["capability"]["qualifications"]
        }
        for check in session.scalars(
            select(RequirementCheck)
            .where(RequirementCheck.eval_id == run.eval_id)
            .order_by(RequirementCheck.req_id)
        ):
            definition = definitions[check.req_id]
            qual = qualifications.get(check.qual_id)
            views.append(
                RequirementCheckView(
                    req_id=check.req_id,
                    name=definition["name"],
                    req_level=definition["reqLevel"],
                    needed_stage=definition["neededStage"],
                    due_at=definition["dueAt"],
                    capability_status=qual["reviewStatus"] if qual else None,
                    result=check.display_result,
                    reason=check.reason,
                )
            )
    readiness = session.scalar(
        select(ReadinessCheck)
        .where(
            ReadinessCheck.opp_id == context.opportunity.opp_id,
            ReadinessCheck.superseded_at.is_(None),
        )
        .order_by(ReadinessCheck.created_at.desc())
    )
    return {
        "requirements": views,
        "approval_eligibility": ApprovalEligibility(
            eligible=not run.blocks_approval if run else False,
            reason=shown_blocker_text(run.blocker_text) if run else "평가 후 확인할 수 있습니다.",
            readiness_checked=bool(run and run.timing_requirements["readiness"]),
            readiness_needs_recheck=bool(readiness and readiness.reset_at),
            allowed_purposes=[],
        ),
    }


def _process_links(context: DetailContext) -> dict:
    from geosan.api.app import logger
    from geosan.rules.engine import evaluate
    from geosan.rules.models import EvaluationInput

    session, run = context.session, context.evaluation
    if run is None:
        return {"process_links": []}
    links = run.input_snapshot["processLinks"]
    results = {}
    stale = False
    for definition in links:
        row = session.get(OppProcessLink, definition["linkId"])
        if row is None or row.source_eval_id != run.eval_id:
            stale = True
        else:
            results[row.link_id] = (row.current_result, row.current_reason)
    if stale:
        document = {
            **run.input_snapshot,
            "evidence": [row for row in run.input_snapshot["evidence"] if not row.get("blocked")],
        }
        recalculated = evaluate(EvaluationInput.model_validate(document))
        results = {
            row.link_id: (row.result, row.reason) for row in recalculated.process_link_results
        }
        logger.info("eval.link_recomputed", extra={"oppId": run.opp_id, "evalId": run.eval_id})
    views = []
    for definition in links:
        process = get_process(session, definition["processCode"], dataset_kind=run.dataset_kind)
        result, reason = results[definition["linkId"]]
        views.append(
            ProcessLinkView(
                link_id=definition["linkId"],
                process_code=definition["processCode"],
                process_name=process.name if process else None,
                applied_material=definition["appliedMaterial"],
                result=result,
                reason=reason,
            )
        )
    return {"process_links": views}


def _evidence(context: DetailContext) -> dict:
    session, run = context.session, context.evaluation
    if run:
        ids = [
            row["evidenceId"] for row in run.input_snapshot["evidence"] if not row.get("blocked")
        ]
        rows = session.scalars(
            select(Evidence)
            .where(
                Evidence.opp_id == context.opportunity.opp_id,
                Evidence.evidence_id.in_(ids),
                Evidence.security_grade != "FORBIDDEN",
            )
            .order_by(Evidence.evidence_id)
        )
    else:
        rows = list_evidence(session, context.opportunity.opp_id)
    return {
        "evidence": [
            EvidenceView(
                evidence_id=row.evidence_id,
                source_grade=row.source_grade,
                certainty=row.certainty_confirmed or row.certainty_proposed,
                is_llm_proposed=row.is_llm_proposed,
                quote=row.quote,
                source_ref=row.source_ref,
                occurred_at=row.occurred_at.isoformat() if row.occurred_at else None,
                subject=row.subject,
            )
            for row in rows
        ]
    }


def _scores(context: DetailContext) -> dict:
    session, run, batch = context.session, context.evaluation, context.batch
    if run is None:
        return {"scores": None}
    config = run.input_snapshot["ruleConfig"]
    definitions = {row["itemCode"]: row for row in config["newProfileItems"]}
    items = {
        row.item_code: row
        for row in session.scalars(select(ItemJudgment).where(ItemJudgment.eval_id == run.eval_id))
    }
    # 항목별 근거 ID(#176): 평가 때 저장한 판정 ↔ 근거 연결을 그대로 돌려준다.
    evidence_ids: dict[str, list[str]] = {}
    for judgment_id, evidence_id in session.execute(
        select(JudgmentEvidence.judgment_id, JudgmentEvidence.evidence_id)
        .where(JudgmentEvidence.judgment_id.in_([row.judgment_id for row in items.values()]))
        .order_by(JudgmentEvidence.evidence_id)
    ):
        evidence_ids.setdefault(judgment_id, []).append(evidence_id)
    return {
        "scores": Scores(
            E=run.score_e,
            P=run.score_p,
            S=run.score_s,
            R=run.score_r,
            C=run.completion_c,
            items=[
                ScoreItemView(
                    item_code=code,
                    label=definition["label"] or code,
                    state=items[code].state,
                    weight=items[code].weight,
                    match_rate=items[code].match_rate,
                    certainty=items[code].certainty,
                    decay=items[code].decay,
                    score=items[code].score,
                    fact_judged=items[code].fact_judged,
                    summary=items[code].summary,
                    evidence_ids=evidence_ids.get(items[code].judgment_id, []),
                )
                for code, definition in definitions.items()
            ],
            rule_version=batch.rule_version,
            dataset_kind=run.dataset_kind,
            batch_id=batch.batch_id,
            evaluated_at=run.created_at,
        )
    }


def _card_outcome(outcome) -> CardOutcome | None:
    """목록 한 줄의 최신 영업 기록: 큰 단계와 다음 일정(#976). 기록이 없으면 None.

    일정 할 일 한 줄은 일정 날짜가 있을 때만 싣는다(영업 홈 진행 중인 회사 표와 같은 규칙).
    """
    if outcome is None:
        return None
    schedule = outcome.next_schedule_at
    return CardOutcome(
        status=outcome.status,
        next_schedule_at=schedule,
        next_schedule_note=(outcome.next_schedule_note or None) if schedule else None,
    )


def _sales_step_view(state: SalesStepState) -> SalesStepView:
    return SalesStepView(
        code=state.code,
        since=state.since,
        overridden=state.overridden,
        known=[KnownSalesAnswer(**vars(item)) for item in state.known],
        open_questions=state.open_questions,
    )


def _records(context: DetailContext) -> dict:
    outcome = latest_outcome(context.session, context.opportunity.opp_id)
    # 세부 단계와 "통화로 알아낸 것"(#997)은 같은 계산 결과 하나를 쓴다.
    state = sales_step_state(
        context.session, context.opportunity.opp_id, status=outcome.status if outcome else None
    )
    return {
        "records": DetailRecords(
            contact_count=contact_counts(context.session, context.opportunity.opp_id),
            last_contact_at=last_contact_at(context.session, context.opportunity.opp_id),
            sales_step=_sales_step_view(state),
            opinion=opinion_view(latest_opinion(context.session, context.opportunity.opp_id)),
            bookmark=bookmark_view(latest_bookmark(context.session, context.opportunity.opp_id)),
            approval=None,
            outcome=outcome_view(outcome),
            advice=_advice_lines(context.session, context.opportunity.opp_id),
            call_prep=_call_prep_note(context.session, context.opportunity.opp_id),
            handoffs=handoff_notes(context.session, context.opportunity.opp_id),
            learned_facts=learned_facts_for(
                context.session, context.opportunity.opp_id, state.known
            ),
            memo_facts=memo_fact_views(context.session, context.opportunity.opp_id),
        )
    }


def _advice_lines(session: Session, opp_id: str) -> list[AdviceLine]:
    """#742 취소하지 않은 남긴 피드백(rec_note kind ADVICE), 최근 것부터."""
    rows = session.scalars(
        select(Note)
        .where(
            Note.opp_id == opp_id,
            Note.kind == NoteKind.ADVICE,
            Note.cancelled_at.is_(None),
        )
        .order_by(Note.version.desc())
    )
    return [
        AdviceLine(
            note_id=row.note_id, text=mask_text(row.text), at=row.created_at, by=row.staff_key
        )
        for row in rows
    ]


def _call_prep_note(session: Session, opp_id: str) -> CallPrepNote | None:
    """#750 취소하지 않은 가장 최근 다음 통화 준비(rec_note kind CALL_PREP). 없으면 None."""
    row = session.scalars(
        select(Note)
        .where(
            Note.opp_id == opp_id,
            Note.kind == NoteKind.CALL_PREP,
            Note.cancelled_at.is_(None),
        )
        .order_by(Note.version.desc())
        .limit(1)
    ).first()
    if row is None:
        return None
    lines = [mask_text(line.strip()) for line in row.text.split("\n") if line.strip()]
    return CallPrepNote(note_id=row.note_id, lines=lines, at=row.created_at, by=row.staff_key)


HANDOFF_LIMIT = 10


def handoff_notes(session: Session, opp_id: str) -> list[HandoffNote]:
    """#771 취소하지 않은 전달 사항. 확인 전이 먼저, 그 안에서 최근 것부터 최대 10개."""
    rows = list(
        session.scalars(
            select(Note)
            .where(
                Note.opp_id == opp_id,
                Note.kind == NoteKind.HANDOFF,
                Note.cancelled_at.is_(None),
            )
            .order_by(Note.version.desc())
        )
    )
    rows.sort(key=lambda row: row.confirmed_at is not None)
    return [
        HandoffNote(
            note_id=row.note_id,
            text=mask_text(row.text),
            from_=row.staff_key,
            to=row.to_staff_key or "",
            to_team=row.to_team,
            at=row.created_at,
            confirmed_at=row.confirmed_at,
            confirmed_by=row.confirmed_by,
        )
        for row in rows[:HANDOFF_LIMIT]
    ]


detail_sections: list[Callable] = [
    _header,
    _reasons,
    _requirements,
    _process_links,
    _evidence,
    _scores,
    _records,
    _map,
]


@router.get(
    "/opportunities/{oppId}",
    response_model=OpportunityDetailEnvelope,
    response_model_exclude_unset=True,
)
def opportunity_detail(opp_id: Annotated[str, Path(alias="oppId")], session: SessionDep):
    opportunity = session.get(Opportunity, opp_id)
    if opportunity is None:
        raise NotFoundError("선택한 기회가 없습니다.")
    customer = session.get(Customer, opportunity.customer_id)
    run = latest_confirmed_evaluation(session, opp_id)
    if customer is None:
        raise RunFailedError("기회의 고객 연결을 확인해 주세요.")
    opinion = latest_opinion(session, opp_id)
    batch = session.get(EvaluationBatch, run.batch_id) if run else None
    context = DetailContext(session, opportunity, customer, run, batch)
    revenue, metrics = local_financials_for(session, opportunity, customer)
    data = dict(
        stage=None,
        homepage_needs_confirm=False,
        recontact=None,
        eval_id=run.eval_id if run else None,
        previous_eval_id=run.previous_eval_id if run else None,
        reevaluated=bool(
            run
            and run.previous_eval_id is not None
            and (opinion is None or opinion.eval_id != run.eval_id)
        ),
        score_change=score_change(session, run),
        annual_revenue=revenue,
        financial_metrics=metrics,
    )
    for section in detail_sections:
        data.update(section(context))
    detail = OpportunityDetail(**data)
    detail.review_items = review_items_for_detail(session, opp_id, detail)
    # 경계 모델의 별칭이 계약과 달라진 상태에서는 약속에 없는 점수 키를 내보내지 않는다.
    if (
        detail.scores is not None
        and not {"E", "P", "S", "R", "C"} <= detail.scores.model_dump(by_alias=True).keys()
    ):
        raise RunFailedError(
            "상세 정보를 표시할 수 없습니다.",
            next_action="목록의 최신 평가를 확인하고 오류 번호와 함께 문의해 주세요.",
        )
    return OpportunityDetailEnvelope(
        data=detail,
        meta=Meta(
            updated_at=run.created_at if run else opportunity.created_at,
            has_virtual_data=run.is_virtual if run else opportunity.is_virtual,
            dataset_kind=run.dataset_kind if run else opportunity.dataset_kind,
        ),
    )


def _address_region(address: str | None) -> str | None:
    """계약 C1: 원본 주소의 시·군. 공백이 사라진 비교용 주소는 사용하지 않는다."""
    parts = address.split() if address else []
    if not parts:
        return None
    if parts[0].endswith(("광역시", "특별시")) or parts[0].startswith("세종"):
        return parts[0]
    # "천안시서북구"처럼 구가 붙은 주소도 천안시로 묶는다(#521).
    return (address_city(address) or parts[1]) if len(parts) > 1 else None


@dataclass(frozen=True)
class _Placement:
    """카드 한 장의 묶음·이유·조정과 `sort=contact` 정렬 키(#610, 근거 상태 묶음 #675)."""

    bucket: str
    basis: str
    adjust: RankAdjust | None
    order_key: tuple
    # #943 승인한 담당자 선호에 맞았으면 그 승인 카드 값. 근거 있음 묶음에서만.
    preference: PreferenceAdjust | None = None


def _contact_placements(
    session: Session,
    rows: list[tuple[EvaluationRun, EvaluationRun, Opportunity, Customer]],
    *,
    codes_by_opportunity: dict[str, set[str]],
    processes: list[tuple[str, str]],
) -> dict[str, _Placement]:
    """추천 순으로 세운 `rows`의 회사마다 근거 상태 묶음 자리를 계산한다(계약 C1, #610·#675).

    최신 검토 의견·영업 단계·성사/거절 기록·근거 수는 요청당 한 번씩만 읽는다(회사마다 읽지
    않는다). 점수·분류·기존 순위는 읽기만 하고 아무것도 저장하지 않는다.
    """
    if not rows:
        return {}
    runtime = runtime_for(session)
    settings = runtime.app_settings.contact_list
    if settings is None or settings.evidence_ready_min is None:
        # 기준을 코드에서 지어내지 않는다(규칙 ⑩). 설정이 없으면 목록을 내지 않고 알린다.
        raise RunFailedError(
            "추천 목록 묶음 기준(contactList.evidenceReadyMin)이 설정에 없습니다. "
            "앱 설정 파일을 확인해 주세요."
        )
    # 살아 있는 근거 수(#675): 상세 화면 근거 목록(list_evidence)과 같은 기준으로 한 번에 센다.
    evidence_counts = dict(
        session.execute(
            select(Evidence.opp_id, func.count())
            .where(
                Evidence.superseded_at.is_(None),
                Evidence.security_grade != SecurityGrade.FORBIDDEN.value,
            )
            .group_by(Evidence.opp_id)
        ).all()
    )
    # 카드·상세의 최신 값과 같은 순서로 읽어 마지막 행이 남게 한다.
    opinions = dict(
        session.execute(
            select(ReviewOpinion.opp_id, ReviewOpinion.opinion).order_by(
                ReviewOpinion.version, ReviewOpinion.recorded_at
            )
        ).all()
    )
    stages = dict(
        session.execute(
            select(Outcome.opp_id, Outcome.status)
            .where(Outcome.cancelled_at.is_(None))
            .order_by(Outcome.version)
        ).all()
    )
    adjust = settings.adjust
    rule = AdjustRule(
        window_days=adjust.window_days,
        min_closed_count=adjust.min_closed_count,
        won_per_step=adjust.won_per_step,
        max_up=adjust.max_up,
        lost_per_step=adjust.lost_per_step,
        max_down=adjust.max_down,
        lost_reasons_counted=frozenset(adjust.lost_reasons_counted),
    )
    # 영업 분석표와 같은 조회·요약 함수로 센다(가상·실제 분리 포함). 세부 단계는 쓰지 않는다.
    results = closed_results(
        load_company_records(
            session,
            dataset_kind=runtime.app_settings.active_dataset_kind.value,
            sales_step_of=lambda _opp_id, _status: None,
        ),
        window_days=rule.window_days,
        now=utcnow(),
        tz=KST,
    )
    lost_reason_order = [code.value for code in LostReasonCode]
    # #943 되먹임 ③: 관리자가 승인한 선호(켜진 것만). 설정이 꺼져 있으면 아무것도 바꾸지 않는다.
    preference = preference_settings(session)
    approvals = active_approvals(session, utcnow()) if preference else []
    approval_combos = [(row.pref_id, combo_of(row)) for row in approvals]
    approval_views = {}
    traits = {}
    if approvals:
        names = dict(processes)
        approval_views = {
            row.pref_id: PreferenceAdjust(
                pref_id=row.pref_id,
                kind=row.kind,
                process_code=row.process_code,
                process_name=names.get(row.process_code) if row.process_code else None,
                industry=row.industry,
                distance_km=float(row.distance_km) if row.distance_km is not None else None,
                approved_at=row.approved_at,
                expires_at=row.expires_at,
            )
            for row in approvals
        }
        traits = company_traits(session, {row[2].opp_id for row in rows})
    placements = {}
    for position, (_original, current, opportunity, customer) in enumerate(rows):
        state = CompanyState(
            opinion=opinions.get(opportunity.opp_id),
            classification_code=current.classification_code,
            relation_status=customer.relation_status,
            outcome_status=stages.get(opportunity.opp_id),
            fit_level=customer.fit_level,
            evidence_count=evidence_counts.get(opportunity.opp_id, 0),
            homepage_url=customer.homepage_url,
            homepage_status=customer.homepage_status,
        )
        bucket, basis = assign_bucket(state, evidence_ready_min=settings.evidence_ready_min)
        # 영업 결과 조정은 점수를 매길 근거가 있는 "근거 있음" 묶음 안에서만 쓴다(#675).
        found = (
            adjustment_for(
                opportunity.opp_id,
                codes_by_opportunity.get(opportunity.opp_id, set()),
                customer.industries or [],
                results,
                rule=rule,
                processes=processes,
                industry_order=runtime.app_settings.industries,
                lost_reason_order=lost_reason_order,
            )
            if bucket == EVIDENCE_READY
            else None
        )
        timing = current.timing_requirements
        level = found.level if found else 0
        matched = (
            first_match(traits[opportunity.opp_id], approval_combos)
            if bucket == EVIDENCE_READY and opportunity.opp_id in traits
            else None
        )
        if matched is not None:
            level = preferred_level(
                level, matched=True, step=preference.step, max_level=preference.max_level
            )
        placements[opportunity.opp_id] = _Placement(
            bucket=bucket,
            basis=basis,
            adjust=RankAdjust.model_validate(found, from_attributes=True) if found else None,
            preference=approval_views.get(matched) if matched else None,
            order_key=contact_order_key(
                bucket=bucket,
                state=state,
                null_fit_level_as=settings.null_fit_level_as,
                level=level,
                valid_until=current.valid_until,
                timing_met_count=(
                    sum(bool(value) for value in timing.values()) if isinstance(timing, dict) else 0
                ),
                score_t=current.score_t,
                base_position=position,
            ),
        )
    return placements


def list_evaluations(session: Session, dataset_kind: str):
    """목록 대상 평가: 마지막 전체 회차 + 그 뒤 모은 평가. (마지막 전체 회차, 평가 조회)를 준다.

    목록과 영업 코치의 "아직 연락 안 한 후보" 표(#774)가 같은 대상을 쓰도록 한 곳에 둔다.
    """
    batch = latest_full_batch(session, dataset_kind=dataset_kind)
    full_batch_id = batch.batch_id if batch else None
    added_eval_ids = collected_evaluations(session, dataset_kind, full_batch_id)
    query = select(EvaluationRun).where(
        or_(
            EvaluationRun.batch_id == full_batch_id if batch else False,
            EvaluationRun.eval_id.in_(added_eval_ids),
        )
    )
    return batch, query


@router.get(
    "/opportunities", response_model=OpportunityListEnvelope, response_model_exclude_unset=True
)
def list_opportunities(
    request: Request,
    response: Response,
    session: SessionDep,
    tab: str = "new",
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(alias="pageSize", ge=1, le=50)] = 20,
    stage: OutcomeStatus | None = None,
    bookmarked: bool | None = None,
    hide_bookmarked: Annotated[bool | None, Query(alias="hideBookmarked")] = None,
    opinion: OpinionFilter | None = None,
    process: ProcessCode | None = None,
    industry: str | None = None,
    region: str | None = None,
    q: str | None = None,
    ingest_batch: Annotated[str | None, Query(alias="batch")] = None,
    sort: str = "rank",
    max_distance_km: Annotated[
        float | None, Query(alias="maxDistanceKm", gt=0, allow_inf_nan=False)
    ] = None,
    # #744: 응답 뒤 조사 대기 줄을 돌릴 때 쓴다. 엑셀 내려받기가 직접 부를 때는 없다.
    background_tasks: BackgroundTasks = None,  # type: ignore[assignment]
):
    runtime = runtime_for(session)
    dataset_kind = runtime.app_settings.active_dataset_kind
    if industry is not None and industry not in runtime.app_settings.industries:
        raise InputError("설정 목록에 있는 산업군을 선택해 주세요.")
    params = request.query_params
    if tab != "new" or ("filter" in params and params["filter"] not in supported_filters):
        raise InputError("이 목록의 추가 필터는 아직 연결되지 않았습니다.")
    if bookmarked and hide_bookmarked:
        raise InputError("관심 기업만 보기와 관심 기업 빼기는 함께 고를 수 없습니다.")
    # 정렬(#516): rank = 추천 순(기본), recent = 들어온 시각 최신 순.
    # contact(#610·#675) = 근거 상태 묶음 순(근거 있음 → 근거 조금 → 홈페이지 없음 → 조사 전 →
    # 끝난 회사). rank의 뜻은 그대로다.
    # distance(#658)는 페이지를 나누기 전 전체 대상의 거리를 사용한다.
    if sort not in ("rank", "recent", "contact", "distance"):
        raise InputError(
            "지원하지 않는 정렬 방식입니다. 추천 순, 등록일 최신순, 가까운 순 중에서 선택해 주세요."
        )
    if max_distance_km is not None and (
        max_distance_km not in runtime.app_settings.distance_filter_presets_km
    ):
        raise InputError("설정에 있는 거리 범위를 선택해 주세요.")
    distance_requested = sort == "distance" or max_distance_km is not None
    if distance_requested and (
        runtime.app_settings.geosan.lat is None or runtime.app_settings.geosan.lng is None
    ):
        raise AppError(
            "거산의 기준 좌표가 준비되지 않았습니다.",
            "운영 담당자가 거산의 기준 좌표를 등록한 뒤 다시 열어 주세요.",
            status=503,
        )
    # #744: 이 서버가 오늘 처음 받는 목록 읽기면 응답 뒤 조사 대기 줄을 이어서 돌린다.
    if background_tasks is not None:
        continue_queue_today(session, background_tasks)
    # 실시간 보완 결과와 그 결과로 정한 순서·거리 조건을 캐시에 남기지 않는다.
    response.headers["Cache-Control"] = "no-store"
    response.headers["Pragma"] = "no-cache"
    progress = latest_ingest(session, dataset_kind.value)
    batch, query = list_evaluations(session, dataset_kind.value)
    full_batch_id = batch.batch_id if batch else None
    all_population = select(query.subquery().c.opp_id)
    # 목록 머리 "관심 기업 ○곳"(#675): 다른 거르기 조건과 무관하게 목록 대상 안의 관심 기업 수.
    bookmarked_count = session.scalar(
        select(func.count()).select_from(
            query.where(EvaluationRun.opp_id.in_(bookmarked_opp_ids())).subquery()
        )
    )
    if ingest_batch is not None:
        selected_batch = ingest_batch
        if ingest_batch == "latest":
            selected_batch = progress.batch_id if progress else None
        query = query.where(
            EvaluationRun.opp_id.in_(
                select(Opportunity.opp_id)
                .join(Customer, Opportunity.customer_id == Customer.customer_id)
                .where(Customer.ingest_batch_id == selected_batch if selected_batch else False)
            )
        )
    if bookmarked:
        # 관심으로 켜 둔 기회만(#356). false·없음은 거르지 않는다.
        # 선택지(공정·지역·산업) 건수도 관심 기업 안에서 세도록 건수 계산보다 먼저 건다(#516).
        query = query.where(EvaluationRun.opp_id.in_(bookmarked_opp_ids()))
    if hide_bookmarked:
        # 관심으로 고른 회사를 뺀다(#675). 공정·지역·산업 곳 수와 묶음별 곳 수도 뺀 뒤에 세도록
        # 관심 기업 보기와 같은 자리(건수 계산보다 먼저)에서 건다.
        query = query.where(EvaluationRun.opp_id.not_in(bookmarked_opp_ids()))
    population = select(query.subquery().c.opp_id)
    # 재투입으로 교체된 연결은 빼고, 같은 기회·공정은 한 번만 센다.
    # 확정 여부(#659)도 같은 조회 한 번으로 모아 읽는다. 카드마다 다시 읽지 않는다.
    links = session.execute(
        select(OppProcessLink.opp_id, OppProcessLink.process_code, OppProcessLink.state)
        .where(OppProcessLink.opp_id.in_(population), OppProcessLink.superseded_at.is_(None))
        .distinct()
    ).all()
    codes_by_opportunity: dict[str, set[str]] = {}
    confirmed_by_opportunity: dict[str, set[str]] = {}
    for opp_id, code, link_state in links:
        codes_by_opportunity.setdefault(opp_id, set()).add(code)
        if link_state == LINK_CONFIRMED:
            confirmed_by_opportunity.setdefault(opp_id, set()).add(code)
    processes = load_process_catalog(session, dataset_kind)
    # 목록 머리 선택란(#361): 기회가 0곳인 공정도 count 0으로 싣는다.
    # 거산 공정 전부를 역량 파일 순서로 보낸다.
    process_counts = [
        ProcessCount(
            process_code=row.code,
            process_name=re.sub(r"\s*—\s*가상\s*$", "", row.name),
            count=sum(row.code in codes for codes in codes_by_opportunity.values()),
        )
        for row in processes
    ]
    if stage is not None:
        current_stage = (
            select(Outcome.status)
            .where(Outcome.opp_id == EvaluationRun.opp_id, Outcome.cancelled_at.is_(None))
            .order_by(Outcome.version.desc())
            .limit(1)
            .scalar_subquery()
        )
        query = query.where(func.coalesce(current_stage, "NOT_EXECUTED") == stage)
    if opinion is not None:
        # 상세·카드의 최신 의견과 같은 순서(버전, 그다음 저장 시각)로 마지막 행을 본다.
        current_opinion = (
            select(ReviewOpinion.opinion)
            .where(ReviewOpinion.opp_id == EvaluationRun.opp_id)
            .order_by(ReviewOpinion.version.desc(), ReviewOpinion.recorded_at.desc())
            .limit(1)
            .scalar_subquery()
        )
        query = query.where(
            current_opinion.is_(None) if opinion == "NONE" else current_opinion == opinion
        )
    for filter_function in list_filters:
        query = filter_function(session, query, request)
    # 지역·산업 곳 수는 지금 걸러 본 목록 안에서 센다(#370): 관심·수집 회차에 더해
    # 의견·영업 단계·대시보드 칸 조건까지 건 뒤의 회사만 센다. 공정 곳 수(위)는 그대로 둔다.
    # 지역·산업·검색어 조건은 아래에서 따로 걸어, 고른 뒤에도 다른 선택지의 곳 수가 남는다.
    facet_ids = set(session.scalars(select(query.subquery().c.opp_id)))
    companies = session.execute(
        select(Opportunity, Customer)
        .join(Customer, Opportunity.customer_id == Customer.customer_id)
        .where(Opportunity.opp_id.in_(population))
    ).all()
    tab_companies = [
        (opportunity, customer)
        for opportunity, customer in companies
        if opportunity.opp_id in facet_ids
        and (process is None or process in codes_by_opportunity.get(opportunity.opp_id, set()))
    ]
    industry_counts = [
        IndustryCount(
            industry=name,
            count=sum(name in (customer.industries or []) for _, customer in tab_companies),
        )
        for name in runtime.app_settings.industries
        if any(name in (customer.industries or []) for _, customer in tab_companies)
    ]
    city_counts = Counter(
        city
        for _, customer in tab_companies
        if (city := _address_region(customer.address)) is not None
    )
    presets = runtime.app_settings.list_filters.region_presets
    region_counts = [
        RegionCount(region=preset.label, count=count, preset=True)
        for preset in presets
        if (count := sum(city_counts[city] for city in set(preset.cities))) > 0
    ] + [
        RegionCount(region=city, count=count, preset=False)
        for city, count in sorted(city_counts.items(), key=lambda item: (-item[1], item[0]))
    ]
    selected_cities = next(
        (set(preset.cities) for preset in presets if preset.label == region), {region}
    )
    search = q.strip().casefold() if q else ""
    if industry is not None or region is not None or search:
        matching_ids = [
            opportunity.opp_id
            for opportunity, customer in tab_companies
            if (industry is None or industry in (customer.industries or []))
            and (region is None or _address_region(customer.address) in selected_cities)
            and (
                not search
                or any(
                    search in value.casefold()
                    for value in [customer.name, opportunity.item, *(customer.industries or [])]
                )
            )
        ]
        query = query.where(EvaluationRun.opp_id.in_(matching_ids))
    if process is not None:
        query = query.where(
            EvaluationRun.opp_id.in_(
                select(OppProcessLink.opp_id).where(
                    OppProcessLink.process_code == process,
                    OppProcessLink.superseded_at.is_(None),
                )
            )
        )
    total = session.scalar(select(func.count()).select_from(query.subquery()))
    rows = []
    originals = list(session.scalars(query))
    # 최신 평가·기회·고객을 회사마다 따로 묻지 않고 한 번씩 모아 읽는다(#686).
    opp_ids = [original.opp_id for original in originals]
    currents = latest_confirmed_evaluations(session, opp_ids)
    opportunities_by_id = {
        row.opp_id: row
        for row in session.scalars(select(Opportunity).where(Opportunity.opp_id.in_(opp_ids)))
    }
    customer_ids = {row.customer_id for row in opportunities_by_id.values()}
    customers_by_id = {
        row.customer_id: row
        for row in session.scalars(select(Customer).where(Customer.customer_id.in_(customer_ids)))
    }
    for original in originals:
        current = currents.get(original.opp_id)
        opportunity = opportunities_by_id.get(original.opp_id)
        customer = customers_by_id.get(opportunity.customer_id) if opportunity else None
        if current is None or opportunity is None or customer is None:
            raise RunFailedError("목록의 기회·고객·평가 연결을 확인해 주세요.")
        rows.append((original, current, opportunity, customer))
    rows.sort(key=lambda row: candidate_order(row[0], row[1], row[3], full_batch_id))
    distances = None
    if distance_requested:
        distances = customer_distances(
            session,
            [row[3] for row in rows],
            {row[3].customer_id: row[2].opp_id for row in rows},
            runtime.app_settings,
            live=False,
        )
        if max_distance_km is not None:
            rows = [
                row
                for row in rows
                if (km := distances[row[3].customer_id]) is not None and km <= max_distance_km
            ]
            total = len(rows)
        if sort == "distance":
            # Python의 안정 정렬로 같은 거리와 미확인끼리는 기존 추천 순을 지킨다.
            rows.sort(
                key=lambda row: (
                    distances[row[3].customer_id] is None,
                    distances[row[3].customer_id] or 0,
                )
            )
    # 근거 상태 묶음(#610·#675): 추천 순으로 세운 자리 번호를 마지막 정렬 키로 넘긴다.
    placements = _contact_placements(
        session,
        rows,
        codes_by_opportunity=codes_by_opportunity,
        processes=[(row.code, process_display_name(row.name)) for row in processes],
    )
    bucket_counts = Counter(placements[row[2].opp_id].bucket for row in rows)
    bucket_ranks: dict[str, int] = {}
    explore_opp_id = None
    if sort == "contact":
        rows.sort(key=lambda row: placements[row[2].opp_id].order_key)
        preference = preference_settings(session)
        if preference is not None:
            # #943 안전장치③: 근거 있음 위쪽 자리가 모두 선호 회사면 선호 밖 한 곳을 남긴다.
            by_id = {row[2].opp_id: row for row in rows}
            order, explore_opp_id = keep_explore_slot(
                [row[2].opp_id for row in rows],
                ready={key for key, value in placements.items() if value.bucket == EVIDENCE_READY},
                preferred={key for key, value in placements.items() if value.preference},
                top_n=preference.explore_top_n,
            )
            rows = [by_id[opp_id] for opp_id in order]
        # 카드 번호는 묶음 안 순서다(묶음마다 1부터).
        seen: Counter[str] = Counter()
        for row in rows:
            name = placements[row[2].opp_id].bucket
            seen[name] += 1
            bucket_ranks[row[2].opp_id] = seen[name]
    if sort == "recent":
        # 들어온 시각이 최신인 회사를 앞에 두고, 시각이 없는(사례 파일) 회사는 뒤에 둔다.
        # 추천 순으로 먼저 정렬해 두었으므로 같은 시각끼리는 그 순서가 유지된다(안정 정렬).
        rows.sort(key=lambda row: recent_order(row[3]))
    start = (page - 1) * page_size
    visible_rows = rows[start : start + page_size]
    if distances is None:
        distances = customer_distances(
            session,
            [row[3] for row in visible_rows],
            {row[3].customer_id: row[2].opp_id for row in visible_rows},
            runtime.app_settings,
            live=False,
        )
    # 검토사항 줄에 쓸 구체적인 말(#659): 보이는 카드의 평가 기록을 모아 한 번에 읽는다.
    check_points = card_check_points(session, [row[1] for row in visible_rows])
    cards = []
    for position, (original, current, opportunity, customer) in enumerate(
        visible_rows, start=start + 1
    ):
        outcome = latest_outcome(session, opportunity.opp_id)
        # #976: 관심 기업 줄의 접촉 요약. 상세와 같은 함수로 세어 값이 늘 같다.
        contacts = contact_counts(session, opportunity.opp_id)
        linked = codes_by_opportunity.get(opportunity.opp_id, set())
        confirmed = confirmed_by_opportunity.get(opportunity.opp_id, set())
        process_codes = [row.code for row in processes if row.code in linked]
        # 확정된 공정만(#659). 같은 공정에 확정 행과 AI 제안 행이 함께 있으면 확정으로 본다.
        confirmed_codes = [code for code in process_codes if code in confirmed]
        cards.append(
            OpportunityCard(
                distance_km=distances[customer.customer_id],
                **discovery_fields(customer),
                ingest_batch_id=customer.ingest_batch_id,
                ingested_at=customer.ingested_at,
                is_new_in_latest_batch=bool(
                    progress and customer.ingest_batch_id == progress.batch_id
                ),
                research_state=research_state(
                    customer, progress, scored=current.score_s is not None
                ),
                score_state=_score_state(
                    current, ai_pending=has_ai_pending_inputs(session, opportunity.opp_id)
                ),
                relation_status=customer.relation_status,
                region=_address_region(customer.address),
                industries=customer.industries or [],
                contact_count=contacts.total,
                contact_by_method=CardContactByMethod(
                    call=contacts.call, email=contacts.email, visit=contacts.visit
                ),
                last_contact_at=last_contact_at(session, opportunity.opp_id),
                sales_step=sales_step_state(
                    session, opportunity.opp_id, status=outcome.status if outcome else None
                ).code,
                process_codes=process_codes,
                confirmed_process_codes=confirmed_codes,
                proposed_process_count=len(process_codes) - len(confirmed_codes),
                check_points=check_points[current.eval_id].check_points,
                core_evidence_gaps=check_points[current.eval_id].core_evidence_gaps,
                check_kinds=check_points[current.eval_id].check_kinds,
                opp_id=opportunity.opp_id,
                bucket=placements[opportunity.opp_id].bucket,
                bucket_basis=placements[opportunity.opp_id].basis,
                rank_adjust=placements[opportunity.opp_id].adjust,
                preference_adjust=placements[opportunity.opp_id].preference,
                explore_slot=opportunity.opp_id == explore_opp_id,
                rank=bucket_ranks[opportunity.opp_id]
                if sort == "contact"
                else position
                if (
                    process is not None
                    or industry is not None
                    or region is not None
                    or ingest_batch is not None
                    or sort in {"recent", "distance"}
                    or original.batch_id != full_batch_id
                    or (customer.ingest_batch_id is not None and current.score_s is None)
                )
                else original.original_rank,
                title=f"{customer.name} · {opportunity.item}",
                classification_code=current.classification_code,
                core_evidence_recheck=current.core_evidence_recheck_flag,
                score_s=current.score_s,
                score_display=current.score_display,
                reason=current.reason,
                blocker=Blocker(
                    text=shown_blocker_text(current.blocker_text),
                    blocks_approval=current.blocks_approval,
                ),
                next_action=current.next_action,
                records=CardRecords(
                    opinion=opinion_view(latest_opinion(session, opportunity.opp_id)),
                    bookmark=bookmark_view(latest_bookmark(session, opportunity.opp_id)),
                    outcome=_card_outcome(outcome),
                ),
                stage=None,
                is_virtual=current.is_virtual,
                is_recontact=False,
                recontact=None,
                eval_id=current.eval_id,
                reevaluated=current.eval_id != original.eval_id,
                dataset_kind=current.dataset_kind,
            )
        )
    not_evaluated = session.scalar(
        select(func.count())
        .select_from(Opportunity)
        .where(
            Opportunity.dataset_kind == dataset_kind.value,
            Opportunity.created_at > batch.created_at if batch else True,
            Opportunity.opp_id.not_in(all_population),
        )
    )
    return OpportunityListEnvelope(
        data=cards,
        meta=Meta(
            updated_at=batch.created_at if batch else None,
            latest_ingest=progress,
            has_virtual_data=any(card.is_virtual for card in cards),
            dataset_kind=dataset_kind,
            total=total,
            process_counts=process_counts,
            industry_counts=industry_counts,
            region_counts=region_counts,
            not_evaluated_count=not_evaluated,
            bucket_counts=BucketCounts(**{name.lower(): bucket_counts[name] for name in BUCKETS}),
            bookmarked_count=bookmarked_count,
        ),
    )
