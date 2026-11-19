#!/bin/sh
set -eu
: "${PGDATA:=/var/lib/pgsql/data}"
if [ ! -f "$PGDATA/PG_VERSION" ]; then
    echo "Database not provisioned at $PGDATA; run database-provision first" >&2
    exit 1
fi

PKGS="lighttpd postgresql18 postgresql18-contrib bellsoft-java17"

ENABLE_CACHE="${ENABLE_CACHE:-false}"
case "${ENABLE_CACHE}" in
    true | TRUE | yes | YES | 1 | on | ON)
        echo "cache enabled"
        APKARGS=""
        mkdir -p /var/cache/apk
        if [ ! -e /etc/apk/cache ]; then
            ln -s /var/cache/apk /etc/apk/cache
        fi
        ;;
    false | FALSE | no | NO | 0 | off | OFF)
        echo "cache disable"
        APKARGS="--no-cache"
        ;;
    *)
        echo "Invalid value: $ENABLED" >&2
        exit 1
        ;;
esac

if [ -z "${MIRROR_OVERRIDE:-}" ]; then
    echo "finding fastest mirror"
    apk update
    apk add ${APKARGS} curl

    BEST_MIRROR=""
    BEST_TIME="999999"

    for MIRROR in $(curl -s http://dl-cdn.alpinelinux.org/alpine/MIRRORS.txt); do
        MEASUREMENT="$(curl -s --connect-timeout 2 --max-time 5 -w '%{time_total}' -o /dev/null "$MIRROR" || echo "999")"
        TIME="$(echo "scale=0;(${MEASUREMENT} * 1000)/1" | bc)"
        if [ "$(echo "${TIME} < ${BEST_TIME}" | bc -l)" -eq 1 ]; then
            BEST_TIME="${TIME}"
            BEST_MIRROR="${MIRROR}"
        fi
        echo "${TIME}ms ${MIRROR}"
    done
    apk del curl
    echo "selected mirror: ${BEST_MIRROR}"
else
    echo "mirror already selected: ${MIRROR_OVERRIDE}"
    BEST_MIRROR="${MIRROR_OVERRIDE}"
fi
sed -i "s|.*/alpine/|"${BEST_MIRROR}"|" /etc/apk/repositories
apk update
apk ${APKARGS} upgrade

apk add ${APKARGS} ca-certificates
if ! grep -Fxq 'https://apk.bell-sw.com/main' /etc/apk/repositories; then
    echo "https://apk.bell-sw.com/main" >>/etc/apk/repositories
fi
wget -O /etc/apk/keys/info@bell-sw.com-5fea454e.rsa.pub \
    https://apk.bell-sw.com/info@bell-sw.com-5fea454e.rsa.pub
apk update
apk add ${APKARGS} ${PKGS}

# install -m 0755 /dist/bin-backend /usr/local/bin/bin-backend
install -d /usr/local/lib/bin-backend
install -m 0644 /dist/bin-backend.jar /usr/local/lib/bin-backend/bin-backend.jar
if [ ! -f /run/backend-secrets/spring.datasource.password ]; then
    echo "Backend password file missing; run database-provision first" >&2
    exit 1
fi

echo "starting PostgreSQL"

install -d -o postgres -g postgres -m 0755 /run/postgresql
chown -R postgres:postgres "$PGDATA"
chmod 0750 "$PGDATA"
ls -ld "$PGDATA"
stat -c '%a %U:%G %n' "$PGDATA"

su -s /bin/sh postgres -c "pg_ctl -D '$PGDATA' -o '-k /run/postgresql -h 127.0.0.1 -p 5432' -w start"
# /usr/local/bin/bin-backend &
java -jar /usr/local/lib/bin-backend/bin-backend.jar &
BACKEND_PID=$!
if [ -f /run/local-certs/lighttpd.pem ]; then
    lighttpd -D -f /etc/lighttpd/lighttpd-https.conf &
else
    lighttpd -D -f /etc/lighttpd/lighttpd.conf &
fi
LIGHTTPD_PID=$!

cleanup() {
    trap - TERM INT EXIT

    kill "$BACKEND_PID" "$LIGHTTPD_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
    wait "$LIGHTTPD_PID" 2>/dev/null || true

    echo "Stopping PostgreSQL..."
    su -s /bin/sh postgres -c \
        "pg_ctl -D '$PGDATA' -m fast -w stop" || true

}

trap cleanup TERM INT EXIT

wait -n "$LIGHTTPD_PID" "$BACKEND_PID"
# If either foreground service exits, restart the entire app container.
exit 1
