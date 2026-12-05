-- Review existing penalties before applying:
-- existing riders default to active; historical restrictions need reconciliation.
BEGIN;

ALTER TABLE public.riders
    ADD COLUMN account_status VARCHAR(20) NOT NULL DEFAULT 'active',
    ADD CONSTRAINT chk_riders_account_status
        CHECK (account_status IN ('active', 'suspended', 'blocked'));

COMMIT;
