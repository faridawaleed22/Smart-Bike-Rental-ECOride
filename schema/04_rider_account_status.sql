-- Safe, repeatable migration for rider account status.
-- Existing riders default to active. Review historical penalty records separately
-- before manually applying suspended/blocked statuses; do not infer expiry dates.
BEGIN;

ALTER TABLE public.riders
    ADD COLUMN IF NOT EXISTS account_status VARCHAR(20) NOT NULL DEFAULT 'active';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'chk_riders_account_status'
          AND conrelid = 'public.riders'::regclass
    ) THEN
        ALTER TABLE public.riders
            ADD CONSTRAINT chk_riders_account_status
            CHECK (account_status IN ('active', 'suspended', 'blocked'));
    END IF;
END;
$$;

COMMIT;
