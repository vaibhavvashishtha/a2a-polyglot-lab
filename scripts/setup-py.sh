#!/usr/bin/env bash
# Creates python-plans/.venv with the A2A SDK (steps 1-4) and LangChain (step 5). Safe to run twice.
set -e
cd "$(dirname "$0")/../python-plans"
command -v python3 >/dev/null || { echo "✗ python3 not found (need 3.10 or later)"; exit 1; }
[ -d .venv ] || python3 -m venv .venv
.venv/bin/pip install -q --disable-pip-version-check -r requirements.txt -r requirements-llm.txt
echo "✓ python-plans/.venv ready ($(.venv/bin/python --version), a2a-sdk $(.venv/bin/pip show a2a-sdk | sed -n 's/^Version: //p'))"
