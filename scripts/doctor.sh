#!/usr/bin/env bash
# Checks your machine is ready for the A2A live session: three stacks, git, Claude Code, ports.
# Shows only whether keys are set, never their values.
cd "$(dirname "$0")/.." || exit 1

fixes=()
ok()   { printf '  ✓ %s\n' "$1"; }
bad()  { printf '  ✗ %s\n' "$1"; fixes+=("$2"); }
info() { printf '  · %s\n' "$1"; }

echo "Doctor: a2a-polyglot-lab"
echo
echo "Three stacks"
if command -v node >/dev/null 2>&1 && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 22 ]; then
  ok "node $(node -v)"
else
  bad "node 22 or later not found" "Install Node 22 (see docs/setup.md)"
fi
if command -v python3 >/dev/null 2>&1 && python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 10) else 1)'; then
  ok "$(python3 --version)"
else
  bad "python 3.10 or later not found" "sudo apt install -y python3 python3-venv (see docs/setup.md)"
fi
if python3 -c 'import venv, ensurepip' >/dev/null 2>&1; then ok "python3 venv module"; else bad "python3-venv missing" "sudo apt install -y python3-venv"; fi
jv=$(java -version 2>&1 | grep -v 'Picked up' | sed -n 's/.*version "\([0-9]*\).*/\1/p' | head -n 1)
if [ -n "$jv" ] && [ "$jv" -ge 17 ]; then ok "java $jv"; else bad "java 17 or later not found" "sudo apt install -y openjdk-21-jdk-headless"; fi
if command -v mvn >/dev/null 2>&1; then ok "$(mvn -v 2>/dev/null | grep -m1 'Apache Maven' | cut -d' ' -f1-3)"; else bad "maven not found" "sudo apt install -y maven"; fi
if command -v git >/dev/null 2>&1; then ok "$(git --version)"; else bad "git not found" "sudo apt install -y git"; fi
if [ -n "$(git config user.email 2>/dev/null)" ]; then ok "git email set"; else bad "git email not set" "git config --global user.name \"Your Name\" && git config --global user.email \"you@example.com\""; fi

echo
echo "Project"
if [ -d node_modules/@a2a-js/sdk ]; then ok "JS: @a2a-js/sdk $(node -p 'require("./node_modules/@a2a-js/sdk/package.json").version')"; else bad "node_modules missing" "npm ci"; fi
if [ -x python-plans/.venv/bin/python ] && python-plans/.venv/bin/python -c 'import a2a' 2>/dev/null; then
  ok "Python: a2a-sdk $(python-plans/.venv/bin/pip show a2a-sdk 2>/dev/null | sed -n 's/^Version: //p')"
else
  bad "python-plans/.venv missing" "npm run setup:py"
fi
if [ -f java-supervisor/target/quarkus-app/quarkus-run.jar ]; then ok "Java: Supervisor Agent built (a2a-java 1.5.1.Final)"; else bad "Java agent not built yet (first build downloads ~60 MB)" "npm run setup:java"; fi
for port in 4200 4201 4202 4300; do
  if (exec 3<>/dev/tcp/127.0.0.1/$port) 2>/dev/null; then info "port $port is in use (fine if it is your agents or the UI; npm run down frees it)"; else ok "port $port free"; fi
done

echo
echo "Keys (only whether they are set, never the value)"
if [ -n "${OPENROUTER_API_KEY:-}" ]; then ok "OPENROUTER_API_KEY set: step 5 uses LangChain + OpenRouter"
elif [[ "${ANTHROPIC_BASE_URL:-}" == *openrouter.ai* ]]; then ok "Claude Code's OpenRouter key will be used for step 5"
else info "No OpenRouter key in this shell: step 5 writes the sentence from a template instead (the demo still runs)"; fi
if [ "${LANGSMITH_TRACING:-}" = "true" ] && [ -n "${LANGSMITH_API_KEY:-}" ]; then info "LangSmith tracing on (instructor demo)"; else info "LangSmith tracing off (optional, instructor demo only)"; fi
if command -v claude >/dev/null 2>&1; then ok "claude $(claude --version 2>/dev/null | head -n 1) (run claude, then /status)"; else info "claude not found: not needed for the live steps, only for the stretch"; fi

echo
if [ "${#fixes[@]}" -eq 0 ]; then
  echo "ALL GOOD"
else
  echo "Fix these, then run npm run doctor again:"
  i=1; for f in "${fixes[@]}"; do echo "  $i. $f"; i=$((i + 1)); done
  exit 1
fi
