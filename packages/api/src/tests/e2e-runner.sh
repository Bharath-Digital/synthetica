#!/usr/bin/env bash
#
# E2E Test Runner for Synthetica Strategy Engine
#
# Usage:
#   ./e2e-runner.sh                    # Uses default API URL
#   ./e2e-runner.sh <custom-api-url>   # Uses custom API URL
#

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$(dirname "$SCRIPT_DIR")"
PACKAGES_DIR="$(dirname "$API_DIR")"

# Default API URL (can be overridden via argument or env var)
DEFAULT_API_URL="https://synthetica-api.ashwinsokke.workers.dev"

if [ -n "${1:-}" ]; then
  export API_BASE_URL="$1"
elif [ -z "${API_BASE_URL:-}" ]; then
  export API_BASE_URL="$DEFAULT_API_URL"
fi

echo "Running E2E tests against: $API_BASE_URL"
echo ""

# Run the test script with tsx
cd "$PACKAGES_DIR/api"
npx tsx src/tests/e2e-strategy.ts

exit_code=$?

if [ $exit_code -eq 0 ]; then
  echo ""
  echo "E2E tests completed successfully!"
else
  echo ""
  echo "E2E tests failed with exit code: $exit_code"
fi

exit $exit_code
