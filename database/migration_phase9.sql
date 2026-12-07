-- ============================================================
-- Phase 9 Migration: Chrome extension + shareable reports
-- ============================================================
-- source: where the interview happened — 'web' (built-in room) or
--         'extension' (Google Meet / Zoom captured by the Chrome extension).
-- report_share_token: when set, anyone with /shared/<token> can view the
--         candidate report read-only. The interviewer can revoke it (set NULL).

ALTER TABLE interviews
    ADD COLUMN IF NOT EXISTS source VARCHAR(20) NOT NULL DEFAULT 'web',
    ADD COLUMN IF NOT EXISTS report_share_token UUID UNIQUE;

ALTER TABLE interviews DROP CONSTRAINT IF EXISTS interviews_source_check;
ALTER TABLE interviews
    ADD CONSTRAINT interviews_source_check CHECK (source IN ('web', 'extension'));
