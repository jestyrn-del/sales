#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
python3 tests/check_fixture.py
npm --prefix src/web ci --no-audit
npm --prefix src/web run build
dotnet build src/Api -c Release
python3 tests/startup.py
