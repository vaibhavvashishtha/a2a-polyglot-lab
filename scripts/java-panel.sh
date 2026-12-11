#!/usr/bin/env bash
# npm run panel:java -- D3 / npm run approve:java -- Kiran [--reject]: runs the Java panel (java-panel/) with Maven.
# Usage: scripts/java-panel.sh <Panel|Approve> [args...]
cd "$(dirname "$0")/../java-panel" || exit 1
main="$1"; shift
exec mvn -q -B compile exec:java -Dexec.mainClass="vyom.panel.$main" -Dexec.args="$*" 2>&1 | grep -v '^Picked up '
