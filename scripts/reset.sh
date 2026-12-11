#!/usr/bin/env bash
# npm run reset: back to the start after a rehearsal. Stops the agents and UI, keeps your typing in git stash,
# switches to main and clears the paused-task file. Nothing is deleted from git.
cd "$(dirname "$0")/.." || exit 1
bash scripts/down.sh >/dev/null
if [ -n "$(git status --porcelain)" ]; then git stash push -u -q -m "reset ($(date +%H:%M))" && echo "  ✓ your changes are saved in git stash"; fi
git switch -q main && echo "  ✓ on main (the start)"
rm -rf .state && echo "  ✓ cleared .state/"
echo "  To throw away saved typing for good: git stash clear"
