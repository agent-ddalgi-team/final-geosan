"""메모 글에서 뽑은 사실 가운데 담당자가 확인해 기업 정보에 올린 글의 표(#997 2단계, 계약 C6).

PM 결정 2026-11-29. 덧붙이기만 한다. 같은 fact_key의 마지막 행이 현재 글과 결정이다.
"""

import sqlalchemy as sa
from alembic import op

revision = "rec_023"
down_revision = "rec_022"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rec_memo_fact",
        sa.Column("fact_row_id", sa.String(40), primary_key=True),
        sa.Column("fact_key", sa.String(40), nullable=False),
        sa.Column("opp_id", sa.String(40), sa.ForeignKey("opp_opportunity.opp_id"), nullable=False),
        sa.Column("text", sa.String(200), nullable=False),
        sa.Column("source_record_kind", sa.String(16), nullable=False),
        sa.Column("source_record_id", sa.String(40), nullable=False),
        sa.Column("decision", sa.String(16), nullable=False),
        sa.Column("staff_key", sa.String(64), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("created_by", sa.String(64), nullable=False),
        sa.Column("session_ref", sa.String(64), nullable=True),
        sa.Column("dataset_kind", sa.String(32), nullable=True),
        sa.Column("is_virtual", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_rec_memo_fact_fact_key", "rec_memo_fact", ["fact_key"])
    op.create_index("ix_rec_memo_fact_opp_id", "rec_memo_fact", ["opp_id"])


def downgrade() -> None:
    op.drop_index("ix_rec_memo_fact_opp_id", table_name="rec_memo_fact")
    op.drop_index("ix_rec_memo_fact_fact_key", table_name="rec_memo_fact")
    op.drop_table("rec_memo_fact")
