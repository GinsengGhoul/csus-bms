#!/bin/sh
set -eu
: "${BMS_DB_PASSWORD:?BMS_DB_PASSWORD must be set}"
export DEBIAN_FRONTEND=noninteractive
: "${PGDATA:=/var/lib/pgsql/data}"
export PGDATA
case "${DEMO:-false}" in
  true | TRUE | yes | YES | 1 | on | ON) DEMO=true ;;
  false | FALSE | no | NO | 0 | off | OFF) DEMO=false ;;
  *) echo "Invalid DEMO value: $DEMO" >&2; exit 1 ;;
esac
export DEMO

# Keep downloaded packages in the optional Compose apt cache.
rm -f /etc/apt/apt.conf.d/docker-clean
echo 'APT::Keep-Downloaded-Packages "true";' >/etc/apt/apt.conf.d/keep-cache
apt-get update
apt-get install -y --no-install-recommends ca-certificates curl openssl jq
if ! jq -e 'type == "object" and (.users | type == "array" and length > 0)' /config/database-users.json >/dev/null; then
  echo "Invalid database-users.json: expected an object containing a nonempty users array." >&2
  exit 1
fi
curl --fail --location https://www.postgresql.org/media/keys/ACCC4CF8.asc \
  -o /usr/share/keyrings/pgdg.asc
echo 'deb [signed-by=/usr/share/keyrings/pgdg.asc] https://apt.postgresql.org/pub/repos/apt trixie-pgdg main' \
  >/etc/apt/sources.list.d/pgdg.list
mkdir -p /etc/postgresql-common
echo 'create_main_cluster = false' >/etc/postgresql-common/createcluster.conf
apt-get update
apt-get install -y --no-install-recommends postgresql-18
export PATH="/usr/lib/postgresql/18/bin:$PATH"

install -d -o postgres -g postgres -m 0700 "$PGDATA"
if [ -f "$PGDATA/postmaster.pid" ]; then
  if runuser -u postgres -- pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
    echo "Database is running; stop app before provisioning." >&2
    exit 1
  fi
  echo "Removing stale PostgreSQL PID file."
  rm -f "$PGDATA/postmaster.pid"
fi
chown -R postgres:postgres "$PGDATA"
if [ ! -f "$PGDATA/PG_VERSION" ]; then
  # C collation avoids glibc-specific locale data in the Alpine runtime.
  runuser -u postgres -- initdb -D "$PGDATA" --locale=C --encoding=UTF8 \
    --data-checksums --auth-local=trust --auth-host=scram-sha-256
fi
if [ "$(cat "$PGDATA/PG_VERSION")" != 18 ]; then
  echo "Expected PostgreSQL 18; major-version migration requires pg_upgrade or dump/restore." >&2
  exit 1
fi
install -d -o postgres -g postgres -m 0755 /run/postgresql
runuser -u postgres -- pg_ctl -D "$PGDATA" \
  -o "-k /run/postgresql -h ''" -w start
trap 'runuser -u postgres -- pg_ctl -D "$PGDATA" -m fast -w stop' EXIT

runuser -u postgres -- psql -X -v ON_ERROR_STOP=1 -h /run/postgresql -U postgres -d postgres <<'SQL'
\getenv app_password BMS_DB_PASSWORD
SET password_encryption = 'scram-sha-256';
SELECT 'CREATE ROLE csus_bms_api LOGIN'
WHERE NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'csus_bms_api')
\gexec
SELECT format('ALTER ROLE csus_bms_api LOGIN PASSWORD %L', :'app_password')
\gexec
SELECT 'CREATE DATABASE csus_bms OWNER csus_bms_api'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'csus_bms')
\gexec
SQL

if [ "$DEMO" = true ]; then
  if ! jq -e 'type == "array" and length > 0 and all(.[];
    (.name | type == "string" and length >= 1 and length <= 64) and
    (.description | . == null or type == "string") and
    (.latitude | type == "number" and . >= -90 and . <= 90) and
    (.longitude | type == "number" and . >= -180 and . <= 180))' /config/bins.json >/dev/null; then
    echo "Invalid bins.json: expected a nonempty array of names, descriptions, and valid coordinates." >&2
    exit 1
  fi
fi
runuser -u postgres -- psql -X -v ON_ERROR_STOP=1 -h /run/postgresql \
  -U postgres -d csus_bms -f /build/schema.sql

# Optional development CA and server certificate. Only the CA certificate is
# retained for importing into browsers; its private signing key is discarded.
case "${GEN_LOCAL_CERT:-false}" in
  true | TRUE | yes | YES | 1 | on | ON)
    cert_dir=/certs
    install -d -m 0755 "$cert_dir"
    if [ -f "$cert_dir/ca.crt" ] && [ -f "$cert_dir/lighttpd.pem" ]; then
      echo "Local development certificate already exists; keeping it."
    elif [ -e "$cert_dir/ca.crt" ] || [ -e "$cert_dir/lighttpd.pem" ]; then
      echo "Incomplete local certificate set in $cert_dir; remove it before regenerating." >&2
      exit 1
    else
      umask 077
      openssl req -x509 -newkey rsa:3072 -nodes \
        -keyout "$cert_dir/ca.key" -out "$cert_dir/ca.crt" -days 3650 \
        -subj "/CN=CSUS BMS Local Development CA" \
        -addext "basicConstraints=critical,CA:TRUE" \
        -addext "keyUsage=critical,keyCertSign,cRLSign"
      openssl req -new -newkey rsa:2048 -nodes \
        -keyout "$cert_dir/server.key" -out "$cert_dir/server.csr" \
        -subj "/CN=bms.csus.edu"
      cat >"$cert_dir/server.ext" <<'EOF'
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=DNS:bms.csus.edu,DNS:localhost,IP:127.0.0.1
EOF
      openssl x509 -req -in "$cert_dir/server.csr" \
        -CA "$cert_dir/ca.crt" -CAkey "$cert_dir/ca.key" \
        -CAcreateserial -out "$cert_dir/server.crt" -days 825 -sha256 \
        -extfile "$cert_dir/server.ext"
      cat "$cert_dir/server.crt" "$cert_dir/server.key" >"$cert_dir/lighttpd.pem"
      chmod 0644 "$cert_dir/ca.crt"
      chmod 0600 "$cert_dir/lighttpd.pem"
      rm -f "$cert_dir/ca.key" "$cert_dir/server.key" \
        "$cert_dir/server.csr" "$cert_dir/server.crt" \
        "$cert_dir/server.ext" "$cert_dir/ca.srl"
      echo "Local CA certificate for browser trust: $cert_dir/ca.crt"
    fi
    ;;
  false | FALSE | no | NO | 0 | off | OFF)
    echo "Local development certificate generation disabled."
    ;;
  *)
    echo "Invalid GEN_LOCAL_CERT value: ${GEN_LOCAL_CERT}" >&2
    exit 1
    ;;
esac

# Spring reads the password as a file, not a process environment variable.
install -d -m 0700 /run/backend-secrets
umask 077
printf '%s' "$BMS_DB_PASSWORD" >/run/backend-secrets/spring.datasource.password.tmp
mv /run/backend-secrets/spring.datasource.password.tmp \
  /run/backend-secrets/spring.datasource.password
