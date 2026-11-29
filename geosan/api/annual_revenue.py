"""Read verified annual financial figures saved beside the local opportunity database."""

import json
import logging
from pathlib import Path

from pydantic import ValidationError
from sqlalchemy.orm import Session

from geosan.api.schemas import AnnualRevenue, FinancialMetrics
from geosan.opportunity.models import Customer, Opportunity
from geosan.rules.codes import Purpose, SecurityGrade

logger = logging.getLogger(__name__)


def load_financial_snapshot(session: Session) -> dict | None:
    """DB 옆 재무 파일 전체(고객 ID → 행). 파일이 없거나 SQLite 파일 DB가 아니면 None.

    여러 회사를 한 번에 볼 때(#1022 회사 찾기·비슷한 회사) 파일을 한 번만 읽으려고 나눴다.
    """
    url = session.get_bind().url
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        return None
    revenue_path = Path(url.database).with_suffix(".annual-revenue.json")
    try:
        rows = json.loads(revenue_path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None
    except (OSError, ValueError):
        logger.warning("financials.local_snapshot_invalid")
        return None
    if not isinstance(rows, dict):
        logger.warning("financials.local_snapshot_invalid")
        return None
    return rows


def financials_from_snapshot(
    rows: dict | None, opportunity: Opportunity, customer: Customer
) -> tuple[AnnualRevenue | None, FinancialMetrics | None]:
    """재무 파일 행 가운데 이 회사 것.

    같은 회사 확인 규칙: 고객 ID·이름·주소가 같고 공개 실제 후보일 때만.
    """
    if (
        rows is None
        or opportunity.is_virtual
        or customer.is_virtual
        or opportunity.purpose != Purpose.NEW_PROPOSAL
        or customer.security_grade != SecurityGrade.PUBLIC
    ):
        return None, None
    row = rows.get(customer.customer_id)
    if (
        not isinstance(row, dict)
        or row.get("name") != customer.name
        or row.get("address") != customer.address
    ):
        return None, None

    revenue = None
    metrics = None
    try:
        if row.get("annualRevenue") is not None:
            revenue = AnnualRevenue.model_validate(row["annualRevenue"])
    except ValidationError:
        logger.warning("financials.local_revenue_invalid")
    try:
        if row.get("financialMetrics") is not None:
            parsed = FinancialMetrics.model_validate(row["financialMetrics"])
            if any(parsed.model_dump().values()):
                # Keep unavailable amounts null when the detail route excludes unset fields.
                metrics = FinancialMetrics.model_validate(parsed.model_dump())
    except ValidationError:
        logger.warning("financials.local_metrics_invalid")
    return revenue, metrics


def local_financials_for(
    session: Session, opportunity: Opportunity, customer: Customer
) -> tuple[AnnualRevenue | None, FinancialMetrics | None]:
    if (
        opportunity.is_virtual
        or customer.is_virtual
        or opportunity.purpose != Purpose.NEW_PROPOSAL
        or customer.security_grade != SecurityGrade.PUBLIC
    ):
        return None, None
    return financials_from_snapshot(load_financial_snapshot(session), opportunity, customer)
