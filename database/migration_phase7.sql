-- ============================================================
-- Phase 7 Migration: Profession-based interviews
-- ============================================================
-- Each interview has a profession track (sde, finance, hr, ...) and an
-- experience level. They decide the AI scoring rubric and report labels.
-- Valid values live in server/src/config/professions.js.

ALTER TABLE interviews
    ADD COLUMN IF NOT EXISTS profession VARCHAR(40) NOT NULL DEFAULT 'general',
    ADD COLUMN IF NOT EXISTS experience_level VARCHAR(20) NOT NULL DEFAULT 'entry';

CREATE INDEX IF NOT EXISTS idx_interviews_profession ON interviews(profession);
