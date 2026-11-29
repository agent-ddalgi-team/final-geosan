"""통화로 알아낸 것을 기업 정보에 올릴지에 대한 담당자 결정 표(#997, 계약 C6, PM 결정 2026-11-29).

덧붙이기만 한다. 같은 회사·같은 질문·같은 들은 답의 마지막 행이 현재 결정과 고친 값이다.
"""

import sqlalchemy as sa
from alembic import op

revision = "rec_022"
down_revision = "rec_021"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rec_learned_fact",
        sa.Column("fact_id", sa.String(40), primary_key=True),
        sa.Column("opp_id", sa.String(40), sa.ForeignKey("opp_opportunity.opp_id"), nullable=False),
        sa.Column("question_id", sa.String(40), nullable=False),
        sa.Column("answer_id", sa.String(40), nullable=False),
        sa.Column("decision", sa.String(16), nullable=False),
        sa.Column("corrected_answer_id", sa.String(40), nullable=True),
        sa.Column("staff_key", sa.String(64), nullable=False),
        sa.Column("created_at", sa.String(40), nullable=False),
        sa.Column("created_by", sa.String(64), nullable=False),
        sa.Column("session_ref", sa.String(64), nullable=True),
        sa.Column("dataset_kind", sa.String(32), nullable=True),
        sa.Column("is_virtual", sa.Boolean(), nullable=False),
    )
    op.create_index("ix_rec_learned_fact_opp_id", "rec_learned_fact", ["opp_id"])


def downgrade() -> None:
    op.drop_index("ix_rec_learned_fact_opp_id", table_name="rec_learned_fact")
    op.drop_table("rec_learned_fact")
