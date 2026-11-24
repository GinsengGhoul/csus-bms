-- BMS_EMAIL_CHANGE_MIGRATION_V1
-- Preserve all existing user-email references when the login email changes.
-- Idempotent: already cascading constraints are left unchanged.
BEGIN;
DO $migration$
DECLARE
    fk record;
    definition text;
BEGIN
    FOR fk IN
        SELECT c.oid, c.conname, n.nspname, t.relname,
               pg_get_constraintdef(c.oid) AS definition
        FROM pg_constraint c
        JOIN pg_class t ON t.oid = c.conrelid
        JOIN pg_namespace n ON n.oid = t.relnamespace
        WHERE c.contype = 'f'
          AND c.confrelid = 'public.users'::regclass
          AND c.confupdtype <> 'c'
          AND c.conparentid = 0
          AND c.confkey = ARRAY[(SELECT attnum FROM pg_attribute
                                  WHERE attrelid = 'public.users'::regclass
                                    AND attname = 'email' AND NOT attisdropped)]::smallint[]
    LOOP
        definition := regexp_replace(fk.definition,
            ' ON UPDATE (NO ACTION|RESTRICT|CASCADE|SET NULL|SET DEFAULT)', '');
        IF definition ~ ' (NOT DEFERRABLE|DEFERRABLE|NOT VALID)' THEN
            definition := regexp_replace(definition,
                ' (NOT DEFERRABLE|DEFERRABLE|NOT VALID)', ' ON UPDATE CASCADE \1');
        ELSE
            definition := definition || ' ON UPDATE CASCADE';
        END IF;
        EXECUTE format('ALTER TABLE %I.%I DROP CONSTRAINT %I, ADD CONSTRAINT %I %s',
            fk.nspname, fk.relname, fk.conname, fk.conname, definition);
    END LOOP;
END;
$migration$;
COMMIT;
