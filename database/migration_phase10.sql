-- ============================================================
-- Phase 10 Migration: email verification + emailed interview invites
-- ============================================================

-- New accounts must confirm their email with a 6-digit code.
-- The column is added with DEFAULT TRUE so accounts that existed before this
-- feature count as verified; the default then switches to FALSE for new sign-ups.
-- (Re-running this file is safe: ADD COLUMN IF NOT EXISTS is a no-op.)
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE users ALTER COLUMN email_verified SET DEFAULT FALSE;

-- One pending code per user (only a hash of the code is stored).
CREATE TABLE IF NOT EXISTS email_verifications (
    user_id      UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    code_hash    VARCHAR(64) NOT NULL,
    expires_at   TIMESTAMPTZ NOT NULL,
    attempts     INTEGER NOT NULL DEFAULT 0,
    last_sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Invite email sent to the candidate when an interview is created.
-- invite_status: NULL (never sent, e.g. extension interviews) | 'sent' | 'failed' | 'skipped'
ALTER TABLE interviews
    ADD COLUMN IF NOT EXISTS invite_status  VARCHAR(20),
    ADD COLUMN IF NOT EXISTS invite_sent_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS invite_error   TEXT;
