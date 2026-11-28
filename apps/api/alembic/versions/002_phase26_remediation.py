"""Phase 26 production remediation schema updates

Revision ID: 002_phase26_remediation
Revises: 001_initial_schema
Create Date: 2026-11-29 00:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '002_phase26_remediation'
down_revision: Union[str, None] = '001_initial_schema'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    if "oauth_states" not in tables:
        op.create_table(
            "oauth_states",
            sa.Column("state", sa.String(128), primary_key=True),
            sa.Column("platform", sa.String(32), nullable=False),
            sa.Column("code_verifier", sa.String(256), nullable=True),
            sa.Column("expires_at", sa.DateTime(), nullable=False),
            sa.Column("consumed_at", sa.DateTime(), nullable=True),
            sa.Column("created_at", sa.DateTime(), nullable=True),
        )
        op.create_index("ix_oauth_states_platform", "oauth_states", ["platform"])
        op.create_index("ix_oauth_states_expires_at", "oauth_states", ["expires_at"])

    if "workflow_executions" in tables:
        cols = {c["name"] for c in inspector.get_columns("workflow_executions")}
        if "stage" not in cols:
            op.add_column("workflow_executions", sa.Column("stage", sa.String(64), server_default="CREATED"))
        if "idempotency_key" not in cols:
            op.add_column("workflow_executions", sa.Column("idempotency_key", sa.String(128), nullable=True))
        if "variant_id" not in cols:
            op.add_column("workflow_executions", sa.Column("variant_id", sa.String(64), nullable=True))
        if "publication_ids_json" not in cols:
            op.add_column("workflow_executions", sa.Column("publication_ids_json", sa.Text(), server_default="[]"))
        if "job_ids_json" not in cols:
            op.add_column("workflow_executions", sa.Column("job_ids_json", sa.Text(), server_default="[]"))
        if "updated_at" not in cols:
            op.add_column("workflow_executions", sa.Column("updated_at", sa.DateTime(), nullable=True))

    if "jobs" in tables:
        job_cols = {c["name"] for c in inspector.get_columns("jobs")}
        if "publication_id" not in job_cols:
            op.add_column("jobs", sa.Column("publication_id", sa.String(64), nullable=True))


def downgrade() -> None:
    pass
