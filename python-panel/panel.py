"""npm run panel:py -- D3

The agent-assist panel's backend, Python track. It knows nothing about the agents' languages:
it reads two Agent Cards and sends A2A messages. Same flow and same output as js-panel/src/panel.ts.
  3a  discover both agents        branch track/py-3a
  3b  ask for a grounded answer   branch track/py-3b
  3c  the supervisor: show or pause   branch track/py-3c
Pre-built for you: a2a_helpers.py (connect, send, user_message) and approve.py.
"""
import asyncio
import json
import sys
from pathlib import Path

from a2a_helpers import PLANS_URL, SUPERVISOR_URL, connect, send, user_message

ROOT = Path(__file__).resolve().parent.parent


async def main(qid: str) -> int:
    question = json.loads((ROOT / "data" / "questions.json").read_text()).get(qid, {}).get("question")
    if not question:
        raise SystemExit(f"Unknown question {qid}. Try D1, D2, D3, D7 or T1.")
    print(f"{qid}: {question}")

    try:
        plans = await connect(PLANS_URL)
        supervisor = await connect(SUPERVISOR_URL)
    except ConnectionError as err:
        print(f"✗ {err}\nPanel {qid}: UNAVAILABLE (nothing was sent)")
        return 1
    print(f"found {plans.name} at {PLANS_URL}\nfound {supervisor.name} at {SUPERVISOR_URL}")
    a = await send(plans, "Plans     ", user_message({"questionId": qid, "question": question}))
    if a.state != "COMPLETED":
        print(f"Stopped at Plans ({a.state}). The supervisor was never asked.\nPanel {qid}: NOTHING SHOWN")
        return 0
    answer = a.artifacts["answer"]
    cites = ", ".join(f"{c['recordId']} v{int(c['version'])}" for c in answer["citations"])
    s = await send(supervisor, "Supervisor", user_message({"questionId": qid, "text": answer["text"], "confidence": answer["confidence"]}))
    if s.state == "INPUT_REQUIRED":
        (ROOT / ".state").mkdir(exist_ok=True)
        paused = {"id": qid, "text": answer["text"], "cites": cites, "taskId": s.task_id, "contextId": s.context_id}
        (ROOT / ".state" / "paused.json").write_text(json.dumps(paused))
        print(f"Paused. Supervisor task {s.task_id[:8]} is waiting. Run: npm run approve:py -- Kiran")
    elif s.state == "COMPLETED":
        print(f"Panel {qid}: SHOWN · {answer['text']} [{cites}]")
    else:
        print(f"Panel {qid}: NOTHING SHOWN (supervisor {s.state})")
    return 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1] if len(sys.argv) > 1 else "D3")))
