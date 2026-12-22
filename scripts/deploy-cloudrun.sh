#!/usr/bin/env bash
# Build and deploy ZeroGraph's frontend to Google Cloud Run (--no-build, Node 22).
# Requires:
#   - Active gcloud project (`gcloud config get project`) with billing enabled
#   - Public browser env vars in `.env` (or exported VITE_SUPABASE_*)
# Usage:
#   PROJECT_ID=zerograph-web-2026 REGION=us-east1 SERVICE_NAME=zerograph bash scripts/deploy-cloudrun.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

PROJECT_ID="${PROJECT_ID:-$(gcloud config get project --quiet)}"
: "${PROJECT_ID:?Set PROJECT_ID or configure gcloud default project}"
REGION="${REGION:-us-east1}"
SERVICE_NAME="${SERVICE_NAME:-zerograph}"

echo "Building production bundle for Cloud Run..."
npm ci
npm run typecheck
npm test
npm run build
npm prune --omit=dev

echo "Deploying ${SERVICE_NAME} to Cloud Run (${PROJECT_ID} / ${REGION})..."
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --source . \
  --no-build \
  --base-image=nodejs22 \
  --run-upload \
  --region="${REGION}" \
  --allow-unauthenticated \
  --labels=managed-by=antigravity \
  --quiet

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --format="value(status.url)" \
  --quiet)"

gcloud run services describe "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --format="yaml(status.conditions)" \
  --quiet

echo "Live Cloud Run URL: ${SERVICE_URL}"
echo "Next: add ${SERVICE_URL} to Supabase Auth Redirect URLs and ALLOWED_ORIGINS Edge Function secret."
