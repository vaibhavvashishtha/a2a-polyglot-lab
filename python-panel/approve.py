"""npm run approve:py -- Kiran: a supervisor approves the paused answer (same taskId, same contextId).
npm run approve:py -- Kiran --reject: the supervisor rejects it instead, and nothing is shown.
"""
import asyncio
import json
import sys
from pathlib import Path

from a2a_helpers import SUPERVISOR_URL, connect, send, user_message

STATE = Path(__file__).resolve().parent.parent / ".state" / "paused.json"


async def main(by: str, approve: bool) -> None:
    paused = json.loads(STATE.read_text())
    supervisor = await connect(SUPERVISOR_URL)
    s = await send(supervisor, "Supervisor", user_message({"approve": approve, "by": by}, paused["taskId"], paused["contextId"]))
    print("  same task as before, resumed" if s.task_id == paused["taskId"] else "  (a new task: the old one was not found)")
    STATE.unlink()
    if s.state == "COMPLETED":
        print(f"Panel {paused['id']}: SHOWN (approved by {by}) · {paused['text']} [{paused['cites']}]")
    else:
        print(f"Panel {paused['id']}: NOTHING SHOWN (supervisor {s.state})")


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if a != "--reject"]
    asyncio.run(main(args[0] if args else "Kiran", "--reject" not in sys.argv))
