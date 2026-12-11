"""Supervisor Agent (Vyom's Care Operations team, Python track). An A2A server on port 4200.

The same card and the same rule as the Java Supervisor, so any panel can talk to either one.
  2a  the Agent Card and serve it                                                   branch track/py-2a
  2b  the executor (confident answer -> SHOWN; low confidence -> INPUT_REQUIRED)    branch track/py-2b
  2c  resume (the supervisor's {approve, by} arrives on the same task)              branch track/py-2c
"""
import os

import uvicorn
from a2a.helpers import get_data_parts, new_data_part, new_task_from_user_message, new_text_message, new_text_part
from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore, TaskUpdater
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill
from starlette.applications import Starlette

PORT = int(os.environ.get("SUPERVISOR_PORT", "4200"))
THRESHOLD = 0.7  # from Session 7's threshold sweep

# --- 2a. The Agent Card ------------------------------------------------------
# TODO 2a: card = AgentCard(...): name "Supervisor Agent", version "1.0.0", JSON in and out, streaming on,
#   one AgentInterface (JSONRPC, f"http://localhost:{PORT}/", "1.0"), one AgentSkill "review-answer" with an example.
card = None


# --- 2b. The executor: Care Operations' rule, behind the protocol ------------
class SupervisorExecutor(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        # TODO 2b: confidence >= THRESHOLD -> SHOWN and COMPLETED; below -> INPUT_REQUIRED (pause the same task)
        # TODO 2c: a reply on a paused task ({approve, by}) -> APPROVED and COMPLETED, or REJECTED
        raise NotImplementedError("TODO 2b: the executor is not written yet")

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        raise NotImplementedError("Reviews take under a second; nothing to cancel.")


# --- 2a. Serve it ------------------------------------------------------------
if __name__ == "__main__":
    # TODO 2a: DefaultRequestHandler(executor, InMemoryTaskStore(), card), card routes + JSON-RPC routes at "/", uvicorn.run
    raise SystemExit("TODO 2a: the Supervisor Agent isn't served yet (npm run step -- track/py-2a for the finished step)")
