#!/usr/bin/env bash
# Deploy ZeroGraph's standalone Supabase backend (schema, Edge Functions, secrets).
# Usage:
#   SUPABASE_ACCESS_TOKEN=... SUPABASE_PROJECT_REF=... [GEMINI_API_KEY=...] \
#   [RAZORPAY_KEY_ID=... RAZORPAY_KEY_SECRET=...] [ALLOWED_ORIGINS=...] \
#   [SKIP_DB_PUSH=1] bash scripts/deploy-supabase.sh
set -euo pipefail

: "${SUPABASE_ACCESS_TOKEN:?Set SUPABASE_ACCESS_TOKEN (personal access token from supabase.com/dashboard/account/tokens)}"
: "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF (20-char project ref from Supabase project settings)}"

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

SUPABASE=(npx --yes supabase@latest)

echo "Linking Supabase project ${SUPABASE_PROJECT_REF}..."
if [[ -n "${SUPABASE_DB_PASSWORD:-}" ]]; then
  "${SUPABASE[@]}" link --project-ref "$SUPABASE_PROJECT_REF" --password "$SUPABASE_DB_PASSWORD"
else
  "${SUPABASE[@]}" link --project-ref "$SUPABASE_PROJECT_REF"
fi

if [[ "${SKIP_DB_PUSH:-0}" != "1" ]]; then
  echo "Pushing database migrations..."
  "${SUPABASE[@]}" db push --include-all
else
  echo "Skipping supabase db push (SKIP_DB_PUSH=1; assuming Lovable Cloud dump was restored)."
fi

secret_args=()
[[ -n "${GEMINI_API_KEY:-}" ]] && secret_args+=("GEMINI_API_KEY=${GEMINI_API_KEY}")
[[ -n "${GEMINI_MODEL:-}" ]] && secret_args+=("GEMINI_MODEL=${GEMINI_MODEL}")
[[ -n "${RAZORPAY_KEY_ID:-}" ]] && secret_args+=("RAZORPAY_KEY_ID=${RAZORPAY_KEY_ID}")
[[ -n "${RAZORPAY_KEY_SECRET:-}" ]] && secret_args+=("RAZORPAY_KEY_SECRET=${RAZORPAY_KEY_SECRET}")
[[ -n "${ALLOWED_ORIGINS:-}" ]] && secret_args+=("ALLOWED_ORIGINS=${ALLOWED_ORIGINS}")

if (( ${#secret_args[@]} > 0 )); then
  echo "Syncing ${#secret_args[@]} Edge Function secret(s)..."
  "${SUPABASE[@]}" secrets set --project-ref "$SUPABASE_PROJECT_REF" "${secret_args[@]}"
fi

for fn in business-billing issue-inventory rag-chat rag-embed; do
  echo "Deploying Edge Function: ${fn}..."
  "${SUPABASE[@]}" functions deploy "$fn" --project-ref "$SUPABASE_PROJECT_REF" --no-verify-jwt
done

echo "Done. Verify Auth Site URL, Redirect URLs, and Google OAuth provider in Supabase Dashboard."
