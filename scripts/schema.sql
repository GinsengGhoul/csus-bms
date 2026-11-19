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
CREATE TRIGGER bins_create_readings AFTER INSERT ON bins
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
SELECT uuid, interval_minutes,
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
        UPDATE bins SET last_update = b.last_reading WHERE uuid = b.uuid;
    END LOOP;
END
$$;
\endif
COMMIT;
