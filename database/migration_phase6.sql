-- ============================================================
-- Phase 6 Migration: Student (candidate) accounts
-- ============================================================
-- Students register and log in with JWT like interviewers.
-- An interview is linked to the student account that opened its join link.

-- Allow the 'candidate' role on users.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users
    ADD CONSTRAINT users_role_check
    CHECK (role IN ('interviewer', 'candidate', 'admin'));

-- Link each interview to the student account that claimed it.
ALTER TABLE interviews
    ADD COLUMN IF NOT EXISTS candidate_id UUID
        REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_interviews_candidate ON interviews(candidate_id);
