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
card = AgentCard(
    name="Supervisor Agent",
    description="Vyom Care Operations. Shows confident answers; holds the rest for a supervisor.",
    version="1.0.0",
    default_input_modes=["application/json"],
    default_output_modes=["application/json"],
    capabilities=AgentCapabilities(streaming=True),
    supported_interfaces=[
        AgentInterface(protocol_binding="JSONRPC", url=f"http://localhost:{PORT}/", protocol_version="1.0")
    ],
    skills=[
        AgentSkill(
            id="review-answer",
            name="Review an answer",
            description="Confidence 0.7 or more: shown. Lower: waits for a supervisor to approve.",
            tags=["care", "human-in-the-loop"],
            examples=['{"questionId":"D3","text":"Vyom Unlimited 5G gives 75 GB a month.","confidence":0.9}'],
        )
    ],
)


# --- 2b. The executor: Care Operations' rule, behind the protocol ------------
class SupervisorExecutor(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        resumed = context.current_task is not None  # a supervisor's reply on a paused task?
        task = context.current_task or new_task_from_user_message(context.message)
        if not resumed:
            await event_queue.enqueue_event(task)
        updater = TaskUpdater(event_queue, task.id, task.context_id)
        data = (get_data_parts(context.message.parts) or [{}])[0]
        if resumed:
            by = str(data.get("by"))
            if data.get("approve") is not True:
                await updater.reject(new_text_message(f"Supervisor {by} rejected the answer. Nothing is shown."))
                return
            await updater.add_artifact([new_data_part({"status": "APPROVED", "approvedBy": by})], name="decision")
            await updater.complete(new_text_message(f"Approved by {by}. Shown on the panel."))
            return
        confidence = float(data["confidence"])
        if confidence < THRESHOLD:  # not a failure: pause the same task until a person decides
            ask = f'Confidence {confidence:.2f} is below {THRESHOLD:.2f}. A supervisor must approve it: send {{"approve": true, "by": name}} on this task.'
            await updater.requires_input(updater.new_agent_message([new_text_part(ask), new_data_part({"questionId": str(data.get("questionId")), "threshold": THRESHOLD})]))
            return
        await updater.start_work(new_text_message(f"Confidence {confidence:.2f} is at or above {THRESHOLD:.2f}"))
        await updater.add_artifact([new_data_part({"status": "SHOWN"})], name="decision")
        await updater.complete(new_text_message("Shown on the panel."))

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        raise NotImplementedError("Reviews take under a second; nothing to cancel.")


# --- 2a. Serve it ------------------------------------------------------------
if __name__ == "__main__":
    handler = DefaultRequestHandler(agent_executor=SupervisorExecutor(), task_store=InMemoryTaskStore(), agent_card=card)
    routes = [*create_agent_card_routes(card), *create_jsonrpc_routes(handler, "/")]
    print(f"Supervisor Agent (Python) on http://localhost:{PORT}  card: /.well-known/agent-card.json")
    uvicorn.run(Starlette(routes=routes), host="127.0.0.1", port=PORT, log_level="warning")
