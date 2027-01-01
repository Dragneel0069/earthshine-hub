#!/usr/bin/env bash
# All services and test identities are disposable. The runner never takes a remote URL.
set -euo pipefail
cd "$(dirname "$0")/../.."
for cmd in docker curl node npm python; do command -v "$cmd" >/dev/null; done
python -c 'import playwright.sync_api'
python - <<'PY'
import socket
for port in (58420,58421,58422,58423,58425,58999):
    with socket.socket() as listener:
        listener.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        listener.bind(("127.0.0.1",port))
PY
export TEST_DB_PASS="$(python -c 'import secrets;print(secrets.token_hex(24))')"
export TEST_JWT="$(python -c 'import secrets;print(secrets.token_hex(48))')"
export TEST_AUTOCONFIRM=true
project="zg-test-$(python -c 'import secrets;print(secrets.token_hex(6))')"
stage="$(mktemp -d "$PWD/.zg-stage.XXXXXX")"
export ZG_TEST_PROJECT="$project"
stack=(docker compose -f tests/security/compose.yml -p "$project")
cleanup() {
  if [[ -n ${web_pid:-} ]]; then kill "$web_pid" 2>/dev/null || true; fi
  if [[ -n ${api_pid:-} ]]; then kill "$api_pid" 2>/dev/null || true; fi
  "${stack[@]}" down -v
  rm -rf -- "$stage"
}
trap cleanup EXIT
wait_for_http(){
  for ((i=0; i<60; ++i)); do
    if curl --silent --fail --noproxy '*' "$1" >/dev/null; then return 0; fi
    sleep 1
  done
  echo "Local test service failed to start" >&2
  return 1
}
"${stack[@]}" up -d --wait pg
"${stack[@]}" exec -T pg sh -c 'psql -v ON_ERROR_STOP=1 -U postgres -v password="$POSTGRES_PASSWORD"' < tests/security/bootstrap.sql
"${stack[@]}" up -d auth
wait_for_http http://127.0.0.1:58999/health
psql_local=("${stack[@]}" exec -T pg psql -U postgres -v ON_ERROR_STOP=1 -Xq -1 -f -)
# Start at the application's organization schema in this EMPTY database only.
cat supabase/migrations/20260125{1749,1751,1812,2334}* supabase/migrations/2026012{6011,8132}* | "${psql_local[@]}"
"${psql_local[@]}" < supabase/migrations/20261219124900_workspace_access.sql
"${psql_local[@]}" < supabase/migrations/20261219160000_business_billing.sql
"${psql_local[@]}" < supabase/migrations/20261220034500_inventory_reports.sql
"${psql_local[@]}" < supabase/migrations/20261220160000_business_operations.sql
"${psql_local[@]}" < supabase/migrations/20261220214000_dashboard_owner.sql
"${psql_local[@]}" < supabase/migrations/20261231180000_bulk_supplier_requests.sql
"${psql_local[@]}" < supabase/migrations/20270101090000_subscription_and_single_estimate.sql
"${psql_local[@]}" < supabase/migrations/20270101153000_shared_report_workpapers.sql
"${stack[@]}" up -d rest
wait_for_http http://127.0.0.1:58422/
python tests/security/gateway.py & api_pid=$!
wait_for_http http://127.0.0.1:58421/auth/v1/health
python tests/security/accounts.py
"${psql_local[@]}" < tests/security/contract.sql
# Restore only synthetic data, before the optional report and UI tests.
bash tests/security/restore.sh "$project"
if [[ -n ${DENO_BIN:-} ]]; then python tests/security/reports.py; fi
cp serve.mjs "$stage/"
VITE_SUPABASE_URL=http://127.0.0.1:58421 VITE_SUPABASE_PROJECT_ID=localfixture \
  VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_localfixture npm run build -- --outDir "$stage/dist"
PORT=58420 node "$stage/serve.mjs" & web_pid=$!
wait_for_http http://127.0.0.1:58420/
python tests/security/browser.py
