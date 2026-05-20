-- =============================================================================
-- V11 — Chuyển runbook.tags từ TEXT[] sang JSONB
--
-- Lý do: Hibernate 6.x + hibernate-types-60 (StringArrayType cũ) không tương thích —
-- gây ClassCastException CustomType vs BasicPluralType khi đọc. JSONB là kiểu
-- đã proven (AuthProvider, SecurityEvent, AuditLog) với @Type(JsonType.class).
--
-- Idempotent: chỉ convert nếu column hiện tại là text[].
-- =============================================================================

DO $$
DECLARE
    col_type TEXT;
BEGIN
    SELECT format_type(atttypid, atttypmod) INTO col_type
    FROM pg_attribute
    WHERE attrelid = 'runbook'::regclass
      AND attname = 'tags'
      AND NOT attisdropped;

    IF col_type = 'text[]' THEN
        -- Convert TEXT[] → JSONB array
        ALTER TABLE runbook
            ALTER COLUMN tags TYPE JSONB
            USING CASE
                WHEN tags IS NULL THEN NULL
                ELSE to_jsonb(tags)
            END;
    END IF;
END $$;

-- Index gin trên TEXT[] không còn dùng được sau khi chuyển JSONB
DROP INDEX IF EXISTS idx_runbook_tags;
CREATE INDEX idx_runbook_tags ON runbook USING gin(tags jsonb_path_ops) WHERE deleted_at IS NULL;
