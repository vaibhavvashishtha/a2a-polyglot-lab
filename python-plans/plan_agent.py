"""Plan Answer Agent (Vyom's Catalogue team, Python). An A2A server on port 4201.

Live-coding checkpoints, in the order you type them (see the hand-coding sheet, Python tab):
  1a  the Agent Card            (who I am, what I can do, where to reach me)          branch live/py-1a
  1c  serve it                  (card route + JSON-RPC route, then uvicorn)            branch live/py-1c
  1b  the executor              (question in -> task -> cited answer -> COMPLETED, or REJECTED)   branch live/py-1b
"""
import os

import uvicorn
from a2a.helpers import get_data_parts, get_message_text, new_data_part, new_task_from_user_message, new_text_message
from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import create_agent_card_routes, create_jsonrpc_routes
from a2a.server.tasks import InMemoryTaskStore, TaskUpdater
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentSkill
from starlette.applications import Starlette

import plan_answers

PORT = int(os.environ.get("PLANS_PORT", "4201"))

# --- 1a. The Agent Card ------------------------------------------------------
card = AgentCard(
    name="Plan Answer Agent",
    description="Vyom Catalogue team. Answers plan questions from the catalogue and cites the record.",
    version="1.0.0",
    default_input_modes=["application/json", "text/plain"],
    default_output_modes=["application/json"],
    capabilities=AgentCapabilities(streaming=True),
    supported_interfaces=[
        AgentInterface(protocol_binding="JSONRPC", url=f"http://localhost:{PORT}/", protocol_version="1.0")
    ],
    skills=[
        AgentSkill(
            id="answer-plan-question",
            name="Answer a plan question",
            description="A cited answer with a confidence, or REJECTED when no record backs it or it is out of scope.",
            tags=["plans", "grounded"],
            examples=['{"question":"What\'s the monthly data on postpaid 599?"}'],
        )
    ],
)


# --- 1b. The executor: where the agent does its work -------------------------
class PlanExecutor(AgentExecutor):
    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        task = context.current_task or new_task_from_user_message(context.message)
        if not context.current_task:
            await event_queue.enqueue_event(task)
        updater = TaskUpdater(event_queue, task.id, task.context_id)

        data = (get_data_parts(context.message.parts) or [{}])[0]
        question = data.get("question") or get_message_text(context.message)
        await updater.start_work(new_text_message("Looking up the plan record"))

        result = plan_answers.answer(question)
        if result["outcome"] == "ANSWER":  # step 5: the model writes the sentence, the code checks it
            import plan_compose

            try:
                result, how = plan_compose.write(question, result, task.context_id)
            except Exception as err:  # the model or the network broke: FAILED, not a crash
                await updater.failed(new_text_message(f"Could not write the answer: {type(err).__name__}"))
                return
            await updater.start_work(new_text_message(f"Sentence written by {how}"))
        await updater.add_artifact([new_data_part(result)], name="answer")

        if result["outcome"] == "ANSWER":
            await updater.complete(new_text_message(result["text"]))
        else:
            await updater.reject(new_text_message(result["reason"]))

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        raise NotImplementedError("Answers take under a second; nothing to cancel.")


# --- 1c. Serve it ------------------------------------------------------------
if __name__ == "__main__":
    handler = DefaultRequestHandler(agent_executor=PlanExecutor(), task_store=InMemoryTaskStore(), agent_card=card)
    routes = [*create_agent_card_routes(card), *create_jsonrpc_routes(handler, "/")]
    print(f"Plan Answer Agent (Python) on http://localhost:{PORT}  card: /.well-known/agent-card.json")
    uvicorn.run(Starlette(routes=routes), host="127.0.0.1", port=PORT, log_level="warning")
