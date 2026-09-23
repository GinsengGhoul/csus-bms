#!/bin/sh
PKGS="lighttpd postgresql18 postgresql18-contrib"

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

apk add ${APKARGS} ${PKGS}

echo "starting PostgreSQL"

install -d -o postgres -g postgres -m 0755 /run/postgresql
chown -R postgres:postgres "$PGDATA"
chmod 0750 "$PGDATA"
ls -ld "$PGDATA"
stat -c '%a %U:%G %n' "$PGDATA"

if [ ! -f "$PGDATA/PG_VERSION" ]; then
  echo "No PostgreSQL database found; creating one"

  su -s /bin/sh postgres -c "initdb --locale=en-US.UTF-8 --encoding=UTF8 --data-checksums -D '$PGDATA'"
else
  echo "PostgreSQL database already initialized"
fi

su -s /bin/sh postgres -c "pg_ctl -D '$PGDATA' -o '-k /run/postgresql' -w start"

lighttpd -D -f /etc/lighttpd/lighttpd.conf &
LIGHTTPD_PID=$!

cleanup() {
    trap - TERM INT EXIT

    echo "Stopping PostgreSQL..."
    su -s /bin/sh postgres -c \
        "pg_ctl -D '$PGDATA' -m fast -w stop" || true

    kill "$LIGHTTPD_PID" 2>/dev/null || true
    wait "$LIGHTTPD_PID" 2>/dev/null || true
}

trap cleanup TERM INT EXIT

wait "$LIGHTTPD_PID"
