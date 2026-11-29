"""Read verified annual revenue saved beside the local opportunity database."""

import json
import logging
from pathlib import Path

from sqlalchemy.orm import Session

from geosan.api.schemas import AnnualRevenue
from geosan.opportunity.models import Customer, Opportunity
from geosan.rules.codes import Purpose, SecurityGrade

logger = logging.getLogger(__name__)


def annual_revenue_for(
    session: Session, opportunity: Opportunity, customer: Customer
) -> AnnualRevenue | None:
    if (
        opportunity.is_virtual
        or customer.is_virtual
        or opportunity.purpose != Purpose.NEW_PROPOSAL
        or customer.security_grade != SecurityGrade.PUBLIC
    ):
        return None
    url = session.get_bind().url
    if url.get_backend_name() != "sqlite" or not url.database or url.database == ":memory:":
        return None
    revenue_path = Path(url.database).with_suffix(".annual-revenue.json")
    try:
        rows = json.loads(revenue_path.read_text(encoding="utf-8"))
        row = rows.get(customer.customer_id)
        if row and row["name"] == customer.name and row["address"] == customer.address:
            return AnnualRevenue.model_validate(row["annualRevenue"])
    except FileNotFoundError:
        return None
    except (OSError, ValueError, TypeError, AttributeError, KeyError):
        logger.warning("annual_revenue.local_snapshot_invalid")
    return None
