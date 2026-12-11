#!/usr/bin/env bash
# npm run step -- <checkpoint>: jump to a finished checkpoint when what you typed doesn't work.
#   Checkpoints, in the order you type them: py-1a py-1c py-1b · java-2a java-2b java-2c · ts-3a ts-3b ts-3c
#   then the steps: 4-any-client 5-langchain 6-langgraph solution     (npm run step with no name lists them)
#   One-language tracks: track/ts-1a … track/ts-3c (TypeScript), track/py-… (Python), track/java-… (Java)
# Your typing is kept, not lost: it goes into git stash ("git stash list" shows it, "git stash pop" brings it back).
cd "$(dirname "$0")/.." || exit 1
name="${1:-}"
if [ -z "$name" ]; then
  echo "Checkpoint branches:"; git branch -a --list '*live/*' --list '*track/*' --format='%(refname:short)' | sed 's#^origin/##' | sort -u | sed 's/^/  /'
  echo "Usage: npm run step -- py-1c"; exit 0
fi
case "$name" in track/*) branch="$name" ;; *) branch="live/${name#live/}" ;; esac
git rev-parse -q --verify "$branch" >/dev/null || git rev-parse -q --verify "origin/$branch" >/dev/null || { echo "✗ no branch $branch (npm run step lists them)"; exit 1; }
if [ -n "$(git status --porcelain)" ]; then
  git stash push -u -q -m "my typing before switching to $branch ($(date +%H:%M))" && echo "  ✓ your changes are saved in git stash"
fi
git switch -q "$branch" && echo "  ✓ on $branch"
echo "  Restart what changed: Ctrl+C in terminal 1, then npm run agents (the UI keeps running and finds them again)."
