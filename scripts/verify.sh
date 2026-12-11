#!/usr/bin/env bash
# npm run verify [repo-url-or-bundle]: clones fresh, sets up all three stacks, checks every checkpoint branch end to end.
# Default: the GitHub repo. Run it after you push, and again on the lab VM before class.
set -u
REPO="${1:-https://github.com/vaibhavvashishtha/a2a-polyglot-lab.git}"
WORK="$(mktemp -d)/a2a-polyglot-lab"
pass=0; fail=0
ok()  { pass=$((pass + 1)); echo "  ✓ $1"; }
bad() { fail=$((fail + 1)); echo "  ✗ $1"; }
has() { if grep -qF -- "$2" <<<"$3"; then ok "$1"; else bad "$1 (wanted: $2)"; echo "$3" | tail -6 | sed 's/^/      /'; fi; }
wait_port() { for _ in $(seq 1 120); do (exec 3<>/dev/tcp/127.0.0.1/$1) 2>/dev/null && return 0; sleep 1; done; return 1; }
free_ports() { bash scripts/down.sh >/dev/null 2>&1; for p in 4200 4201 4202 4203 4300; do fuser -k $p/tcp >/dev/null 2>&1 || true; done; sleep 1; }
go() { git switch -q "$1" && echo "$1"; }
start_plans() { (npm run -s plans >/tmp/v-plans.log 2>&1 &); wait_port 4201 || bad "Plan Answer Agent did not start"; }
start_sup() { (npm run -s supervisor >/tmp/v-sup.log 2>&1 &); wait_port 4200 || bad "Supervisor Agent did not start"; sleep 1; }

echo "Cloning $REPO"
git clone -q "$REPO" "$WORK" || { echo "✗ clone failed"; exit 1; }
cd "$WORK"
for b in live/0-start live/py-1a live/py-1c live/py-1b live/java-2a live/java-2b live/java-2c live/ts-3a live/ts-3b live/ts-3c \
         live/1-python-plans live/2-java-supervisor live/3-ts-panel live/4-any-client live/5-langchain live/6-langgraph live/7-dashboard live/solution; do
  git rev-parse -q --verify "origin/$b" >/dev/null && ok "branch origin/$b" || bad "branch origin/$b missing"
done
[ "$(git rev-parse 'a2a-live-solution^{commit}' 2>/dev/null)" = "$(git rev-parse origin/live/solution)" ] && ok "tag a2a-live-solution = live/solution" || bad "tag a2a-live-solution missing or not on live/solution"
free_ports

echo "Setup (main)"
npm ci --silent >/dev/null 2>&1 && ok "npm ci" || bad "npm ci"
npm run -s setup:py >/dev/null 2>&1 && ok "npm run setup:py" || bad "npm run setup:py"
npm run -s setup:java >/dev/null 2>&1 && ok "npm run setup:java (skeleton compiles)" || bad "npm run setup:java"
has "npm run doctor" "ALL GOOD" "$(npm run -s doctor 2>&1)"
has "main: npm run plans:card says TODO 1a" "TODO 1a" "$(npm run -s plans:card 2>&1)"
has "main: npm run plans says TODO 1c" "TODO 1c" "$(timeout 20 npm run -s plans 2>&1)"
npm run -s typecheck >/dev/null 2>&1 && ok "typecheck on main" || bad "typecheck on main"
(npm run -s ui >/tmp/v-ui.log 2>&1 &); wait_port 4300 || bad "UI did not start"
has "main: the UI is up and sees no agents" '"up":false' "$(curl -s localhost:4300/api/agents)"
has "npm run step lists the checkpoints" "live/py-1c" "$(npm run -s step 2>&1)"

echo "Step 1 · Python"
go live/py-1a
has "1a: plans:card prints the card" "Plan Answer Agent 1.0.0 · skill answer-plan-question · JSONRPC 1.0 at http://localhost:4201/" "$(npm run -s plans:card 2>&1)"
echo "# my typing" >> python-plans/plan_agent.py
has "npm run step keeps your typing in a stash" "saved in git stash" "$(npm run -s step -- py-1c 2>&1)"
git stash drop -q
start_plans
has "1c: card served" '"name":"Plan Answer Agent"' "$(curl -s localhost:4201/.well-known/agent-card.json)"
sleep 2
has "1c: the UI found the Plans tile by itself" '"name":"Plan Answer Agent"' "$(curl -s localhost:4300/api/agents)"
has "1c: a send fails: no executor yet" "TODO 1b" "$(cat /tmp/v-plans.log; npm run -s check 2>&1)"
pkill -f plan_agent.py; sleep 1
go live/py-1b; start_plans
out=$(npm run -s check 2>&1)
has "1b: check: D3 COMPLETED" "COMPLETED" "$out"
has "1b: check: Unlimited 5G Max REJECTED" "REJECTED" "$out"

echo "Step 2 · Java"
for b in java-2a java-2b java-2c; do
  go live/$b; fuser -k 4200/tcp >/dev/null 2>&1; sleep 1; start_sup
  has "$b: card served" '"name":"Supervisor Agent"' "$(curl -s localhost:4200/.well-known/agent-card.json)"
  out=$(SUPERVISOR_URL=http://localhost:4200 PLANS_URL=http://localhost:4299 npm run -s check 2>&1)
  case $b in
    java-2a) has "2a: a send fails: executor still TODO" "ERROR" "$out" ;;
    java-2b) has "2b: 0.9 COMPLETED" "COMPLETED" "$out"; has "2b: 0.55 INPUT_REQUIRED" "INPUT_REQUIRED" "$out" ;;
    java-2c) has "2c: reply on the same task COMPLETED" "COMPLETED" "$(grep "reply on the same task" <<<"$out")" ;;
  esac
done
sleep 2
has "the UI found the Supervisor tile by itself" '"name":"Supervisor Agent"' "$(curl -s localhost:4300/api/agents)"

echo "Step 3 · TypeScript"
go live/ts-3a
npm run -s typecheck >/dev/null 2>&1 && ok "3a: typecheck" || bad "3a: typecheck"
has "3a: finds both agents" "found Supervisor Agent at http://localhost:4200" "$(npm run -s panel -- D3 2>&1)"
has "3a: outage stops before sending" "UNAVAILABLE (nothing was sent)" "$(PLANS_URL=http://localhost:4299 npm run -s panel -- D3 2>&1)"
go live/ts-3b
npm run -s typecheck >/dev/null 2>&1 && ok "3b: typecheck" || bad "3b: typecheck"
has "3b: D2 stops at Plans" "Panel D2: NOTHING SHOWN" "$(npm run -s panel -- D2 2>&1)"
free_ports

for b in live/ts-3c live/4-any-client live/5-langchain live/solution; do
  echo "${b}: npm run smoke"
  go "$b"
  npm run -s typecheck >/dev/null 2>&1 && ok "typecheck" || bad "typecheck"
  out=$(env -u OPENROUTER_API_KEY -u ANTHROPIC_BASE_URL npm run -s smoke 2>&1)
  has "smoke on $b" " 0 failed" "$out"
  echo "$out" | grep -E "passed, .* failed" | sed 's/^/      /'
  free_ports
done

echo "Step 6 · LangGraph route"
go live/6-langgraph
npm run -s lg:setup >/dev/null 2>&1 && ok "npm run lg:setup" || bad "npm run lg:setup"
(npm run -s lg:dev >/tmp/v-lg.log 2>&1 &); wait_port 4202 || bad "langgraph dev did not start"
sleep 3
card=$(npm run -s lg:card 2>&1); has "lg:card prints a card URL" "assistant_id=" "$card"
has "card has a JSONRPC 1.0 interface" '"protocolVersion":"1.0"' "$(curl -s "$card")"
has "ask the LangGraph agent (D2)" "NO_RECORD" "$(timeout 60 npm run -s ask -- "$card" "How much data per day on Unlimited 5G Max?" 2>&1)"
free_ports

echo "npm run reset"
has "reset goes back to main" "on main" "$(npm run -s reset 2>&1)"

echo
echo "$pass passed, $fail failed (clone kept at $WORK)"
[ "$fail" -eq 0 ]
