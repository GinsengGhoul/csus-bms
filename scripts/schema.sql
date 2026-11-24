\getenv demo DEMO
BEGIN;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Read the seed files as the provisioning superuser, not the application role.
CREATE TEMP TABLE seed_users AS
SELECT pg_read_file('/config/database-users.json')::jsonb AS data;
GRANT SELECT ON seed_users TO csus_bms_api;
\if :demo
CREATE TEMP TABLE seed_bins AS
SELECT pg_read_file('/config/bins.json')::jsonb AS data;
GRANT SELECT ON seed_bins TO csus_bms_api;
\endif

SET LOCAL ROLE csus_bms_api;
CREATE TABLE IF NOT EXISTS users (
    password_hash text NOT NULL,
    user_type varchar(64) NOT NULL CHECK (length(user_type) BETWEEN 1 AND 64),
    first_name varchar(64) NOT NULL CHECK (length(first_name) BETWEEN 1 AND 64),
    last_name varchar(64) NOT NULL CHECK (length(last_name) BETWEEN 1 AND 64),
    nickname varchar(64) CHECK (length(nickname) BETWEEN 1 AND 64),
    email varchar(254) PRIMARY KEY CHECK (length(email) BETWEEN 9 AND 254),
    phone varchar(15) CONSTRAINT users_phone_length CHECK (length(phone) BETWEEN 10 AND 15),
    phone2 varchar(26) CHECK (length(phone2) BETWEEN 3 AND 26),
    CONSTRAINT users_at_least_one_phone CHECK (phone IS NOT NULL OR phone2 IS NOT NULL)
);

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

LOCK TABLE users IN EXCLUSIVE MODE;
INSERT INTO users (password_hash, user_type, first_name, last_name,
                   nickname, email, phone, phone2)
SELECT crypt(u->>'password', gen_salt('bf', 12)),
       u->>'type', u->'contact'->>'firstName', u->'contact'->>'lastName',
       u->'contact'->>'nickname', u->'contact'->>'email',
       u->'contact'->>'phone', u->'contact'->>'phone2'
FROM seed_users, jsonb_array_elements(data->'users') AS u
WHERE NOT EXISTS (SELECT 1 FROM users);

CREATE TABLE IF NOT EXISTS bins (
    uuid char(32) PRIMARY KEY DEFAULT replace(gen_random_uuid()::text, '-', '')
        CHECK (uuid ~ '^[0-9a-f]{32}$'),
    name varchar(64) NOT NULL CHECK (length(name) BETWEEN 1 AND 64),
    description text NOT NULL DEFAULT '',
    longitude integer NOT NULL CHECK (longitude BETWEEN -18000000 AND 18000000),
    latitude integer NOT NULL CHECK (latitude BETWEEN -9000000 AND 9000000),
    zone varchar(64) NOT NULL DEFAULT 'unmanaged' CHECK (length(zone) BETWEEN 1 AND 64),
    sensor_uuid char(32) UNIQUE CHECK (sensor_uuid IS NULL OR sensor_uuid ~ '^[0-9a-f]{32}$'),
    last_update timestamp
);

ALTER TABLE bins
    ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE bins
    ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

CREATE TABLE IF NOT EXISTS collections (
    collection_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bin_uuid CHAR(32) NOT NULL REFERENCES bins(uuid),
    collected_by VARCHAR(254) NOT NULL REFERENCES users(email),
    collected_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS employee_zones (
    employee_email VARCHAR(254) NOT NULL REFERENCES users(email),
    zone VARCHAR(64) NOT NULL,
    PRIMARY KEY (employee_email, zone),
    CHECK (zone IN ('Zone 1', 'Zone 2'))
);

CREATE TABLE IF NOT EXISTS employee_permissions (
    employee_email VARCHAR(254) PRIMARY KEY REFERENCES users(email),
    can_collect BOOLEAN NOT NULL DEFAULT FALSE,
    can_add BOOLEAN NOT NULL DEFAULT FALSE,
    can_edit BOOLEAN NOT NULL DEFAULT FALSE,
    can_relocate BOOLEAN NOT NULL DEFAULT FALSE,
    can_delete BOOLEAN NOT NULL DEFAULT FALSE,
    can_deactivate BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO employee_permissions (employee_email)
SELECT email
FROM users
WHERE user_type = 'employee' AND deleted_at IS NULL
ON CONFLICT (employee_email) DO NOTHING;

CREATE TABLE IF NOT EXISTS alerts (
    alert_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    bin_uuid CHAR(32) NOT NULL REFERENCES bins(uuid),
    alert_type VARCHAR(64) NOT NULL,
    message TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    acknowledged_at TIMESTAMPTZ,
    acknowledged_by VARCHAR(254) REFERENCES users(email),
    resolved_at TIMESTAMPTZ,
    resolved_by VARCHAR(254) REFERENCES users(email)
);

CREATE UNIQUE INDEX IF NOT EXISTS alerts_one_open_per_type
    ON alerts (bin_uuid, alert_type)
    WHERE resolved_at IS NULL;

-- Each bin owns a readings table; the UUID makes its name safe and stable.
CREATE OR REPLACE FUNCTION create_bin_readings_table() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE format(
        'CREATE TABLE IF NOT EXISTS %I (
            reading_date date NOT NULL,
            reading_time time NOT NULL,
            battery_level integer NOT NULL CHECK (battery_level BETWEEN 0 AND 100000),
            fill_level_l integer NOT NULL CHECK (fill_level_l BETWEEN 0 AND 100000),
            fill_level_r integer NOT NULL CHECK (fill_level_r BETWEEN 0 AND 100000),
            fill_level_c integer NOT NULL CHECK (fill_level_c BETWEEN 0 AND 100000),
            PRIMARY KEY (reading_date, reading_time)
        )', 'readings_' || NEW.uuid);
    RETURN NEW;
END
$$;
CREATE OR REPLACE TRIGGER bins_create_readings AFTER INSERT ON bins
    FOR EACH ROW EXECUTE FUNCTION create_bin_readings_table();

\if :demo
-- Demo data is initialized only for an empty bin inventory.
LOCK TABLE bins IN EXCLUSIVE MODE;
CREATE TEMP TABLE new_demo_bins AS
WITH inserted AS (
    INSERT INTO bins (name, description, longitude, latitude, zone, sensor_uuid)
    SELECT bin->>'name', coalesce(bin->>'description', ''),
           round((bin->>'longitude')::numeric * 100000)::integer,
           round((bin->>'latitude')::numeric * 100000)::integer, 'unmanaged',
           replace(gen_random_uuid()::text, '-', '')
    FROM seed_bins, jsonb_array_elements(data) AS bin
    WHERE NOT EXISTS (SELECT 1 FROM bins)
    RETURNING uuid
)
SELECT uuid FROM inserted;

-- Match script.js: approximately 3.5% inactive, two active low batteries,
-- six active missed readings, and a per-bin reporting interval.
CREATE TEMP TABLE demo_traits AS
WITH traits AS (
    SELECT bins.uuid, bins.name, random() > 0.035 AS active,
           (ARRAY[15, 30, 60, 120, 240])[floor(random() * 5)::integer + 1] AS interval_minutes
    FROM bins JOIN new_demo_bins USING (uuid)
), ranked AS (
    SELECT *, count(*) FILTER (WHERE active) OVER (
        ORDER BY substring(name FROM '[0-9]+')::integer, uuid
    ) AS active_index
    FROM traits
)
SELECT uuid, active, interval_minutes,
       CASE WHEN active AND active_index = 1 THEN 18
            WHEN active AND active_index = 2 THEN 12
            ELSE 72 + floor(random() * 29)::integer END * 1000 AS battery,
       date_trunc('minute', localtimestamp) -
           make_interval(mins => CASE
               WHEN active AND active_index BETWEEN 3 AND 8
                   THEN 735 + floor(random() * 346)::integer
               ELSE floor(random() * (greatest(1, floor(interval_minutes * 0.85)::integer) + 1))::integer
           END) AS last_reading
FROM ranked;

DO $$
DECLARE b record;
BEGIN
    FOR b IN SELECT * FROM demo_traits LOOP
        EXECUTE format(
            'INSERT INTO %I
             SELECT t::date, t::time, $3,
                    floor(random() * 101)::integer * 1000,
                    floor(random() * 101)::integer * 1000,
                    floor(random() * 101)::integer * 1000
             FROM generate_series($1::timestamp - interval ''1 year'', $1::timestamp,
                                  make_interval(mins => $2::integer)) t',
            'readings_' || b.uuid)
        USING b.last_reading, b.interval_minutes, b.battery;
        UPDATE bins SET last_update = b.last_reading, active = b.active
        WHERE uuid = b.uuid;
    END LOOP;
END
$$;

-- Seed collections only for newly generated demo bins. Never seed an existing inventory.
WITH demo_bins AS MATERIALIZED (
    SELECT b.uuid, 0.10 + random() * 0.25 AS collection_chance
    FROM bins b JOIN new_demo_bins n USING (uuid)
    WHERE b.active = TRUE AND random() < 0.90
),
employees AS (
    SELECT array_agg(email ORDER BY email) AS emails
    FROM users
    WHERE user_type = 'employee' AND deleted_at IS NULL
)
INSERT INTO collections (bin_uuid, collected_by, collected_at)
SELECT b.uuid,
       e.emails[1 + floor(random() * cardinality(e.emails))::int],
       CURRENT_TIMESTAMP - d.day_offset * INTERVAL '1 day'
           - random() * INTERVAL '8 hours'
FROM demo_bins b
CROSS JOIN employees e
CROSS JOIN generate_series(1, 30) AS d(day_offset)
WHERE random() < b.collection_chance
  AND cardinality(e.emails) > 0
  AND NOT EXISTS (SELECT 1 FROM collections);

-- Seed alerts from the latest readings of newly generated active demo bins.
DO $$
DECLARE
    b record;
    battery double precision;
    fill double precision;
BEGIN
    FOR b IN SELECT bins.uuid, bins.name FROM bins
             JOIN new_demo_bins USING (uuid) WHERE bins.active = TRUE
    LOOP
        EXECUTE format(
            'SELECT battery_level / 1000.0,
                    GREATEST(fill_level_l, fill_level_r, fill_level_c) / 1000.0
             FROM %I
             ORDER BY reading_date DESC, reading_time DESC
             LIMIT 1',
            'readings_' || b.uuid
        ) INTO battery, fill;

        IF fill >= 95 THEN
            INSERT INTO alerts (bin_uuid, alert_type, message)
            VALUES (b.uuid, 'overflowing', b.name || ' is overflowing')
            ON CONFLICT DO NOTHING;
        ELSIF fill >= 80 THEN
            INSERT INTO alerts (bin_uuid, alert_type, message)
            VALUES (b.uuid, 'nearly_full', b.name || ' is nearly full')
            ON CONFLICT DO NOTHING;
        END IF;

        IF battery <= 20 THEN
            INSERT INTO alerts (bin_uuid, alert_type, message)
            VALUES (b.uuid, 'low_battery', b.name || ' has low battery')
            ON CONFLICT DO NOTHING;
        END IF;
    END LOOP;
END $$;

\endif

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS email_notifications BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS sms_notifications BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS can_receive_alerts BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS notification_deliveries (
                                                       delivery_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
                                                       alert_id BIGINT NOT NULL REFERENCES alerts(alert_id),
                                                       recipient_email VARCHAR(254) NOT NULL,
                                                       channel VARCHAR(10) NOT NULL CHECK (channel IN ('email', 'sms')),
                                                       status VARCHAR(20) NOT NULL DEFAULT 'pending',
                                                       created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                                       sent_at TIMESTAMPTZ,
                                                       UNIQUE (alert_id, recipient_email, channel)
);

COMMIT;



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



-- BMS_EMPLOYEE_PAGES_V1
-- Existing and new employees start with Map and Collection Checklist only.
BEGIN;
ALTER TABLE public.employee_permissions
    ADD COLUMN IF NOT EXISTS allowed_pages text[] NOT NULL DEFAULT ARRAY['map','tasks']::text[];
COMMIT;

