\echo === Connection and table permissions ===
\warn Checking backend database permissions...
SELECT current_user, current_database(),
       (SELECT bool_and(has_table_privilege(current_user, 'public.users', privilege))
        FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS privilege) AS users_access,
       (SELECT bool_and(has_table_privilege(current_user, 'public.bins', privilege))
        FROM unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS privilege) AS bins_access;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM unnest(ARRAY['public.users', 'public.bins']) AS table_name,
                      unnest(ARRAY['SELECT', 'INSERT', 'UPDATE', 'DELETE']) AS privilege
        WHERE NOT has_table_privilege(current_user, table_name, privilege)
    ) THEN
        RAISE EXCEPTION 'Backend role lacks required user or bin table permissions';
    END IF;
END
$$;

\echo === Users (includes password hashes) ===
\warn Exporting users...
TABLE public.users;

\echo === Bins ===
\warn Exporting bins...
TABLE public.bins;

\echo === up to 100 readings per bin, oldest first ===
\warn Exporting up to 100 readings per bin...
SELECT format(
    'SELECT %L AS bin_name, %L AS bin_uuid; SELECT * FROM public.%I ORDER BY reading_date, reading_time, reading_time LIMIT 100;',
    name, uuid, 'readings_' || uuid)
FROM public.bins
ORDER BY name, uuid
\gexec
