#!/usr/bin/env bash
set -euo pipefail
if [ "${VERCEL_ENV:-}" = "production" ]; then
  # Push Convex functions + schema to prod, then build with the prod URL injected
  npx convex deploy --cmd 'npm run build' --cmd-url-env-var-name VITE_CONVEX_URL
else
  # Preview: frontend only, VITE_CONVEX_URL comes from Vercel's Preview env (= dev deployment)
  npm run build
fi