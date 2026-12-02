#!/usr/bin/env bash
# scripts/package-function.sh
# Packages Appwrite Functions by vendoring shared cvmatch_core into each Function's vendor/ directory.
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
CORE_SRC="$REPO_ROOT/packages/python_core/cvmatch_core"

vendor_function() {
  local fn_name="$1"
  local fn_dir="$REPO_ROOT/appwrite/functions/$fn_name"
  local vendor_dir="$fn_dir/vendor"

  if [ ! -d "$fn_dir" ]; then
    return 0
  fi

  echo "=== Packaging $fn_name Appwrite Function ==="
  rm -rf "$vendor_dir"
  mkdir -p "$vendor_dir"

  cp -r "$CORE_SRC" "$vendor_dir/"
  touch "$vendor_dir/__init__.py"

  find "$vendor_dir" -type d -name "__pycache__" -exec rm -rf {} + 2>/dev/null || true
  find "$vendor_dir" -type f -name "*.pyc" -delete 2>/dev/null || true

  echo "Vendored cvmatch_core into $vendor_dir"
}

vendor_function "analyze-cv"
vendor_function "generate-report"

echo "=== Packaging Complete ==="
