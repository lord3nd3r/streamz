#!/bin/sh
set -eu

require() {
  eval "value=\${$1:-}"
  if [ -z "$value" ]; then
    echo "Missing required environment variable: $1" >&2
    exit 1
  fi
  if [ "$value" = "changeme" ]; then
    echo "$1 must not be the default value changeme" >&2
    exit 1
  fi
}

require ICECAST_SOURCE_PASSWORD
require ICECAST_ADMIN_PASSWORD
require ICECAST_AUTH_SECRET

ADMIN_USER="${ICECAST_ADMIN_USER:-admin}"
RELAY_PASSWORD="${ICECAST_RELAY_PASSWORD:-$ICECAST_SOURCE_PASSWORD}"
AUTH_BASE="${ICECAST_AUTH_URL:-http://nextjs:3000/api/icecast/auth}"
AUTH_URL="${AUTH_BASE}?secret=${ICECAST_AUTH_SECRET}"
TEMPLATE="${ICECAST_TEMPLATE:-/icecast.xml.template}"
OUTPUT="${ICECAST_CONFIG_OUT:-/tmp/icecast.xml}"

sed \
  -e "s|__ICECAST_SOURCE_PASSWORD__|${ICECAST_SOURCE_PASSWORD}|g" \
  -e "s|__ICECAST_RELAY_PASSWORD__|${RELAY_PASSWORD}|g" \
  -e "s|__ICECAST_ADMIN_USER__|${ADMIN_USER}|g" \
  -e "s|__ICECAST_ADMIN_PASSWORD__|${ICECAST_ADMIN_PASSWORD}|g" \
  -e "s|__ICECAST_AUTH_URL__|${AUTH_URL}|g" \
  "$TEMPLATE" > "$OUTPUT"

if command -v icecast >/dev/null 2>&1; then
  exec icecast -c "$OUTPUT"
elif command -v icecast2 >/dev/null 2>&1; then
  exec icecast2 -c "$OUTPUT"
else
  echo "Rendered $OUTPUT"
fi
