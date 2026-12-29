#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "$0")" && pwd)"

if [[ ! -f "$root/infra/config.ts" ]]; then
  echo "Missing infra/config.ts. Run: cp infra/config.example.ts infra/config.ts" >&2
  exit 1
fi

echo "==> Building the app"
cd "$root/client"
npm ci
npm run build

echo "==> Synthesizing the stack"
cd "$root/infra"
npm ci
npx cdk synth --quiet

echo "==> Deploying"
npx cdk deploy --app cdk.out "$@"
