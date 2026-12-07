-- ============================================================
-- Phase 8 Migration: AI mock interviews (practice mode)
-- ============================================================
-- A practice session is stored as an interview with mode = 'practice'.
-- The AI plays the interviewer, so there is no interviewer user (interviewer_id is NULL),
-- and the student is candidate_id. Transcripts, candidate reports, analytics and
-- PDFs are reused unchanged.

ALTER TABLE interviews ALTER COLUMN interviewer_id DROP NOT NULL;

ALTER TABLE interviews
    ADD COLUMN IF NOT EXISTS mode VARCHAR(20) NOT NULL DEFAULT 'live',
    ADD COLUMN IF NOT EXISTS practice_config JSONB;

ALTER TABLE interviews DROP CONSTRAINT IF EXISTS interviews_mode_check;
ALTER TABLE interviews
    ADD CONSTRAINT interviews_mode_check CHECK (mode IN ('live', 'practice'));

CREATE INDEX IF NOT EXISTS idx_interviews_mode ON interviews(mode);
