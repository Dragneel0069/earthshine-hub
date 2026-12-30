#!/bin/sh
set -eu
export TEST_ORIGIN=http://127.0.0.1:3891
node_modules/.bin/next start --hostname 127.0.0.1 --port 3891 &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
curl --retry 12 --retry-connrefused --retry-delay 1 -fsS -o /dev/null "$TEST_ORIGIN/"
node test-migration.mjs
node test-api.mjs
