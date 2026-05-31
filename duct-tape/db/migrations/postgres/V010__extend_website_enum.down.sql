-- Down migration: Cannot remove enum values in PostgreSQL
-- This is a no-op. Values 'ships' and 'lab' will remain in the enum.
-- To truly remove them would require recreating the type and all dependent columns.
SELECT 1;
