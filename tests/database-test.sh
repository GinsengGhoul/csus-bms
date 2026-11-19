#!/bin/sh
set -eu

apk add --no-cache postgresql18-client
export PGPASSWORD
PGPASSWORD="$(cat /run/backend-secrets/spring.datasource.password)"
umask 022
output=/output/database-test-output.txt
temporary=/output/database-test-output.txt.tmp
trap 'rm -f "$temporary"' EXIT

echo "Connecting to PostgreSQL as csus_bms_api..."
psql -X -v ON_ERROR_STOP=1 -h 127.0.0.1 -U csus_bms_api -d csus_bms \
    -f /tests/database-test.sql >"$temporary"
chmod 0644 "$temporary"
mv "$temporary" "$output"
echo "Database test passed; results saved to database-test-output.txt."
