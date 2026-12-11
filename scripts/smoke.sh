#!/usr/bin/env bash
# npm run smoke: starts both agents and the UI, runs every command the session uses, checks the output, stops them.
# For the finished panel (live/ts-3c and later). Earlier checkpoints: npm run check.
cd "$(dirname "$0")/.." || exit 1
pass=0; fail=0
check() { # check "<label>" "<expected text>" <command...>
  local label="$1" want="$2"; shift 2
  local out; out=$(timeout 60 "$@" 2>&1)
  if grep -qF -- "$want" <<<"$out"; then pass=$((pass + 1)); echo "  ✓ $label"; else fail=$((fail + 1)); echo "  ✗ $label (wanted: $want)"; echo "$out" | sed 's/^/      /' | tail -8; fi
}
wait_port() { for _ in $(seq 1 120); do (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null && return 0; sleep 1; done; return 1; }

echo "Starting agents (first Java build can take a minute)..."
node scripts/agents.mjs > /tmp/a2a-smoke-agents.log 2>&1 &
agents=$!
trap 'kill -INT $agents 2>/dev/null; wait $agents 2>/dev/null' EXIT
wait_port 4201 && wait_port 4200 || { echo "✗ agents did not start; see /tmp/a2a-smoke-agents.log"; exit 1; }

rm -f .state/paused.json
check "cards: Plan Answer Agent (Python) is found"   "Plan Answer Agent 1.0.0"               npm run -s cards
check "cards: Supervisor Agent (Java) is found"      "Supervisor Agent 1.0.0"                npm run -s cards
check "D3: shown, citing PLAN-POST-599"              "Panel D3: SHOWN · Vyom Unlimited 5G gives 75 GB a month. [PLAN-POST-599 v4]" npm run -s panel -- D3
check "D2: no record, nothing shown"                 "Panel D2: NOTHING SHOWN"               npm run -s panel -- D2
check "D7: two plans match, paused for a supervisor" "Paused. Supervisor task"               npm run -s panel -- D7
check "D7: same task resumed, approved, shown"       "Panel D7: SHOWN (approved by Kiran)"   npm run -s approve -- Kiran
check "outage: Plans down, nothing sent"             "UNAVAILABLE (nothing was sent)"        env PLANS_URL=http://localhost:4299 npm run -s panel -- D3
if [ -f python-plans/ask.py ]; then
  check "Python client -> Java agent"                "SHOWN"                                 npm run -s ask -- http://localhost:4200 '{"questionId":"D3","text":"Vyom Unlimited 5G gives 75 GB a month.","confidence":0.9}'
fi
if grep -q plan_compose python-plans/plan_agent.py; then
  check "plain-text question, cited answer (step 5)" "PLAN-PRE-299"                          npm run -s ask -- http://localhost:4201 "How much data per day does the ₹299 prepaid plan give?"
fi
if [ -f dashboard/server.mjs ]; then
  node dashboard/server.mjs > /tmp/a2a-smoke-dashboard.log 2>&1 &
  dash=$!
  wait_port 4300; sleep 2
  check "UI found the Plan Answer Agent by its card"   '"name":"Plan Answer Agent"'         curl -s localhost:4300/api/agents
  check "UI found the Supervisor Agent by its card"    '"name":"Supervisor Agent"'          curl -s localhost:4300/api/agents
  npm run -s panel -- D7 >/dev/null 2>&1; npm run -s approve -- Kiran >/dev/null 2>&1
  check "UI saw the supervisor pause"                  '"state":"INPUT_REQUIRED"'           curl -s localhost:4300/api/history
  check "UI saw Kiran's approval on the same task"     '"approvedBy":"Kiran"'               curl -s localhost:4300/api/history
  kill $dash 2>/dev/null
fi
echo
echo "$pass passed, $fail failed"
[ "$fail" -eq 0 ]
