"""담당자가 직접 적은 예상 거래 금액 표(#1025, 계약 C6, PM 결정 2026-11-30).

예상 연 매출·원가·단가를 고칠 때마다 새 행으로 남긴다(원가·단가는 그때마다 달라진다).
지우면 행을 지우지 않고 지운 시각·지운 사람만 채운다.
"""

import sqlalchemy as sa
from alembic import op

revision = "rec_024"
down_revision = "rec_023"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rec_deal_estimate",
        sa.Column("estimate_id", sa.String(40), primary_key=True),
        sa.Column("opp_id", sa.String(40), sa.ForeignKey("opp_opportunity.opp_id"), nullable=False),
        sa.Column("revenue_manwon", sa.Integer(), nullable=False),
        sa.Column("cost_manwon", sa.Integer(), nullable=True),
        sa.Column("unit_price_won", sa.Integer(), nullable=True),
        sa.Column("unit_price_unit", sa.String(16), nullable=True),
        sa.Column("basis_note", sa.String(60), nullable=True),
        sa.Column("staff_key", sa.String(64), nullable=False),
        sa.Column("deleted_at", sa.String(40), nullable=True),
        sa.Column("deleted_by", sa.String(64), nullable=True),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("created_by", sa.String(64), nullable=False),
        sa.Column("session_ref", sa.String(64), nullable=True),
        sa.Column("dataset_kind", sa.String(32), nullable=True),
        sa.Column("is_virtual", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_rec_deal_estimate_opp_id", "rec_deal_estimate", ["opp_id"])


def downgrade() -> None:
    op.drop_index("ix_rec_deal_estimate_opp_id", table_name="rec_deal_estimate")
    op.drop_table("rec_deal_estimate")
