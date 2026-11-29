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
    url = session.get_bind().url
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        return None, None
    revenue_path = Path(url.database).with_suffix(".annual-revenue.json")
    try:
        rows = json.loads(revenue_path.read_text(encoding="utf-8"))
        row = rows.get(customer.customer_id)
    except FileNotFoundError:
        return None, None
    except (OSError, ValueError, AttributeError):
        logger.warning("financials.local_snapshot_invalid")
        return None, None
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
