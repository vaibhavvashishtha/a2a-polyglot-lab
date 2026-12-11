#!/usr/bin/env bash
# npm run down: stops whatever is listening on the session's ports (agents 4200/4201, LangGraph 4202, Promotions 4203, UI 4300).
# Use it when a terminal was closed without Ctrl+C and you see "address already in use".
for port in 4200 4201 4202 4203 4300; do
  pids=$( (command -v lsof >/dev/null && lsof -ti tcp:$port -sTCP:LISTEN) || (command -v fuser >/dev/null && fuser $port/tcp 2>/dev/null) )
  if [ -n "$(echo $pids | tr -d ' ')" ]; then kill $pids 2>/dev/null; echo "  ✓ stopped port $port"; else echo "  · port $port was free"; fi
done
