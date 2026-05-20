-- =============================================================================
-- V10 — Hardening: FK ON DELETE behaviors + unique constraints để chặn race
--
-- Code review phát hiện một số FK + uniqueness chưa đủ chặt sau Phase 5/6/7/9:
-- 1. incident: race trong openFromEvent (2 listener cùng emit CI_HEALTH_DOWN) có thể tạo
--    duplicate incident với cùng (source, source_ref). Cần partial UNIQUE.
-- 2. rca_rule.then_runbook_id: runbook bị xóa → rule reference dangling. ON DELETE SET NULL.
-- 3. discovery_*.created_by/triggered_by/applied_by: user bị xóa → FK violation. ON DELETE SET NULL.
-- 4. discovery_finding: applied=true mà applied_at IS NULL là invalid state. CHECK constraint.
-- 5. ci_ticket_link.linked_by, contract.created_by/owner_id: tương tự, ON DELETE SET NULL.
-- =============================================================================

-- ---------- 1. incident — chặn duplicate auto-open race ----------
CREATE UNIQUE INDEX uk_incident_source_ref
    ON incident(source, source_ref)
    WHERE source_ref IS NOT NULL;

-- ---------- 2. rca_rule.then_runbook_id — ON DELETE SET NULL ----------
ALTER TABLE rca_rule
    DROP CONSTRAINT IF EXISTS rca_rule_then_runbook_id_fkey;
ALTER TABLE rca_rule
    ADD CONSTRAINT rca_rule_then_runbook_id_fkey
    FOREIGN KEY (then_runbook_id) REFERENCES runbook(id) ON DELETE SET NULL;

-- ---------- 3. incident_suspect.runbook_id — ON DELETE SET NULL ----------
ALTER TABLE incident_suspect
    DROP CONSTRAINT IF EXISTS incident_suspect_runbook_id_fkey;
ALTER TABLE incident_suspect
    ADD CONSTRAINT incident_suspect_runbook_id_fkey
    FOREIGN KEY (runbook_id) REFERENCES runbook(id) ON DELETE SET NULL;

-- ---------- 4. discovery_* — ON DELETE SET NULL cho user FKs ----------
ALTER TABLE discovery_credential
    DROP CONSTRAINT IF EXISTS discovery_credential_created_by_fkey,
    DROP CONSTRAINT IF EXISTS discovery_credential_updated_by_fkey;
ALTER TABLE discovery_credential
    ADD CONSTRAINT discovery_credential_created_by_fkey
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    ADD CONSTRAINT discovery_credential_updated_by_fkey
        FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE discovery_session
    DROP CONSTRAINT IF EXISTS discovery_session_triggered_by_fkey;
ALTER TABLE discovery_session
    ADD CONSTRAINT discovery_session_triggered_by_fkey
        FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE discovery_finding
    DROP CONSTRAINT IF EXISTS discovery_finding_applied_by_fkey;
ALTER TABLE discovery_finding
    ADD CONSTRAINT discovery_finding_applied_by_fkey
        FOREIGN KEY (applied_by) REFERENCES users(id) ON DELETE SET NULL;

-- ---------- 5. discovery_finding — applied/applied_at consistency ----------
ALTER TABLE discovery_finding
    ADD CONSTRAINT chk_finding_applied_at_consistent
    CHECK ((applied = FALSE AND applied_at IS NULL) OR (applied = TRUE AND applied_at IS NOT NULL));

-- ---------- 6. runbook user FKs — ON DELETE SET NULL ----------
ALTER TABLE runbook
    DROP CONSTRAINT IF EXISTS runbook_created_by_fkey,
    DROP CONSTRAINT IF EXISTS runbook_updated_by_fkey;
ALTER TABLE runbook
    ADD CONSTRAINT runbook_created_by_fkey
        FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    ADD CONSTRAINT runbook_updated_by_fkey
        FOREIGN KEY (updated_by) REFERENCES users(id) ON DELETE SET NULL;

-- ---------- 7. incident user FKs — ON DELETE SET NULL ----------
ALTER TABLE incident
    DROP CONSTRAINT IF EXISTS incident_opened_by_fkey,
    DROP CONSTRAINT IF EXISTS incident_closed_by_fkey;
ALTER TABLE incident
    ADD CONSTRAINT incident_opened_by_fkey
        FOREIGN KEY (opened_by) REFERENCES users(id) ON DELETE SET NULL,
    ADD CONSTRAINT incident_closed_by_fkey
        FOREIGN KEY (closed_by) REFERENCES users(id) ON DELETE SET NULL;

ALTER TABLE incident_event
    DROP CONSTRAINT IF EXISTS incident_event_occurred_by_fkey;
ALTER TABLE incident_event
    ADD CONSTRAINT incident_event_occurred_by_fkey
        FOREIGN KEY (occurred_by) REFERENCES users(id) ON DELETE SET NULL;
