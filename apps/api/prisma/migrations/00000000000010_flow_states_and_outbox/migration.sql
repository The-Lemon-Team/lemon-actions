-- Create FlowOutboxStatus enum idempotently
DO $$
BEGIN
    CREATE TYPE "FlowOutboxStatus" AS ENUM ('PENDING', 'PUBLISHED', 'FAILED');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- Dedicated hot-state table separating mutable runtime state from declarative flows.config
CREATE TABLE IF NOT EXISTS "flow_states" (
    "flow_id" UUID NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "fsm_state" TEXT,
    "last_transition" JSONB,
    "breaker_state" TEXT,
    "failure_count" INTEGER NOT NULL DEFAULT 0,
    "success_count" INTEGER NOT NULL DEFAULT 0,
    "opened_at" TIMESTAMP(3),
    "pending_count" INTEGER NOT NULL DEFAULT 0,
    "window_started_at" TIMESTAMP(3),
    "last_item_at" TIMESTAMP(3),
    "last_flushed_at" TIMESTAMP(3),
    "last_tick_at" TIMESTAMP(3),
    "projection_state" JSONB,
    "pending_queue" JSONB,
    "custom_state" JSONB,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flow_states_pkey" PRIMARY KEY ("flow_id")
);

DO $$
BEGIN
    ALTER TABLE "flow_states"
        ADD CONSTRAINT "flow_states_flow_id_fkey"
        FOREIGN KEY ("flow_id") REFERENCES "flows"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "flow_states_breaker_state_idx" ON "flow_states"("breaker_state");
CREATE INDEX IF NOT EXISTS "flow_states_pending_count_idx" ON "flow_states"("pending_count");
CREATE INDEX IF NOT EXISTS "flow_states_last_tick_at_idx" ON "flow_states"("last_tick_at");

-- Transactional Outbox table for guaranteed bus/SSE delivery
CREATE TABLE IF NOT EXISTS "flow_outbox" (
    "id" UUID NOT NULL,
    "flow_id" UUID,
    "topic" TEXT NOT NULL,
    "impulse_type" TEXT NOT NULL,
    "project_slug" TEXT NOT NULL DEFAULT 'lemon-core',
    "payload" JSONB NOT NULL DEFAULT '{}',
    "metadata" JSONB,
    "dedup_key" TEXT,
    "correlation_id" TEXT,
    "causation_flow_id" UUID,
    "hop_count" INTEGER NOT NULL DEFAULT 0,
    "status" "FlowOutboxStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),

    CONSTRAINT "flow_outbox_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
    ALTER TABLE "flow_outbox"
        ADD CONSTRAINT "flow_outbox_flow_id_fkey"
        FOREIGN KEY ("flow_id") REFERENCES "flows"("id")
        ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "flow_outbox_status_created_at_idx" ON "flow_outbox"("status", "created_at");
CREATE INDEX IF NOT EXISTS "flow_outbox_flow_id_created_at_idx" ON "flow_outbox"("flow_id", "created_at");
CREATE INDEX IF NOT EXISTS "flow_outbox_dedup_key_idx" ON "flow_outbox"("dedup_key");

-- Backfill runtime state cells from existing flows.config and flows.orchestrator_rules safely
INSERT INTO "flow_states" (
    "flow_id",
    "version",
    "fsm_state",
    "last_transition",
    "breaker_state",
    "failure_count",
    "success_count",
    "opened_at",
    "pending_count",
    "window_started_at",
    "last_item_at",
    "last_flushed_at",
    "last_tick_at",
    "projection_state",
    "pending_queue",
    "updated_at"
)
SELECT
    f."id",
    1,
    CASE
        WHEN f."type" = 'FSM' THEN COALESCE(f."config"->>'currentState', f."config"->>'initial')
        ELSE NULL
    END,
    CASE
        WHEN f."type" = 'FSM' THEN f."config"->'lastTransition'
        ELSE NULL
    END,
    CASE
        WHEN f."type" = 'CIRCUIT_BREAKER' THEN COALESCE(f."config"->>'state', 'CLOSED')
        ELSE NULL
    END,
    CASE
        WHEN COALESCE(f."config"->>'failureCount', '') ~ '^\d+$' THEN (f."config"->>'failureCount')::INTEGER
        ELSE 0
    END,
    CASE
        WHEN COALESCE(f."config"->>'successCount', '') ~ '^\d+$' THEN (f."config"->>'successCount')::INTEGER
        ELSE 0
    END,
    CASE
        WHEN COALESCE(f."config"->>'openedAt', '') ~ '^\d{4}-\d{2}-\d{2}T' THEN (f."config"->>'openedAt')::TIMESTAMP(3)
        ELSE NULL
    END,
    CASE
        WHEN COALESCE(f."config"->>'pendingCount', '') ~ '^\d+$' THEN (f."config"->>'pendingCount')::INTEGER
        ELSE 0
    END,
    CASE
        WHEN COALESCE(f."config"->>'windowStartedAt', '') ~ '^\d{4}-\d{2}-\d{2}T' THEN (f."config"->>'windowStartedAt')::TIMESTAMP(3)
        ELSE NULL
    END,
    CASE
        WHEN COALESCE(f."config"->>'lastItemAt', '') ~ '^\d{4}-\d{2}-\d{2}T' THEN (f."config"->>'lastItemAt')::TIMESTAMP(3)
        ELSE NULL
    END,
    CASE
        WHEN COALESCE(f."config"->>'lastFlushedAt', '') ~ '^\d{4}-\d{2}-\d{2}T' THEN (f."config"->>'lastFlushedAt')::TIMESTAMP(3)
        ELSE NULL
    END,
    CASE
        WHEN COALESCE(f."config"->>'lastTickAt', '') ~ '^\d{4}-\d{2}-\d{2}T' THEN (f."config"->>'lastTickAt')::TIMESTAMP(3)
        ELSE NULL
    END,
    f."config"->'projectionState',
    f."orchestrator_rules"->'pendingQueue',
    f."updated_at"
FROM "flows" f
ON CONFLICT ("flow_id") DO NOTHING;
