-- BMS_EMPLOYEE_PAGES_V1
-- Existing and new employees start with Map and Collection Checklist only.
BEGIN;
ALTER TABLE public.employee_permissions
    ADD COLUMN IF NOT EXISTS allowed_pages text[] NOT NULL DEFAULT ARRAY['map','tasks']::text[];
COMMIT;
