#!/bin/sh
set -eu
umask 0077

: "${PORT:=8080}"
: "${HAIKU_DATA_DIR:=/data}"
case "$PORT" in ''|*[!0-9]*) echo 'PORT must be numeric' >&2; exit 1;; esac
if [ -n "${RAILWAY_ENVIRONMENT_ID:-}" ] && [ "${RAILWAY_VOLUME_MOUNT_PATH:-}" != "$HAIKU_DATA_DIR" ]; then
    echo 'Attach a Railway volume at HAIKU_DATA_DIR before deploying.' >&2
    exit 1
fi
if [ -z "${HAIKU_ORIGIN:-}" ] && [ -n "${RAILWAY_PUBLIC_DOMAIN:-}" ]; then
    HAIKU_ORIGIN="https://${RAILWAY_PUBLIC_DOMAIN}"
fi
: "${HAIKU_ORIGIN:?Set HAIKU_ORIGIN to the public HTTPS origin, without a trailing slash}"
export PORT HAIKU_DATA_DIR HAIKU_ORIGIN
if [ -n "${RAILWAY_ENVIRONMENT_ID:-}" ]; then
    export HAIKU_TRUST_RAILWAY_PROXY=1
fi
mkdir -p "$HAIKU_DATA_DIR/sessions"
chown www-data:www-data "$HAIKU_DATA_DIR" "$HAIKU_DATA_DIR/sessions"
chmod 700 "$HAIKU_DATA_DIR" "$HAIKU_DATA_DIR/sessions"
exec apache2-foreground
