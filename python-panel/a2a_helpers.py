"""Small helpers around the official A2A Python SDK, so the live-coded panel stays short (Python track).

The same jobs as js-panel/src/a2a.ts: read a card, send one streaming message, print each event, tell the control room.
"""
import json
import os
import sys
import time
from dataclasses import dataclass, field

import httpx
from a2a.client import A2ACardResolver, Client, ClientConfig, create_client
from a2a.helpers import get_data_parts, get_text_parts, new_data_part, new_message
from a2a.types import Message, Role, SendMessageRequest, TaskState
from google.protobuf.json_format import MessageToDict

PLANS_URL = os.environ.get("PLANS_URL", "http://localhost:4201")
SUPERVISOR_URL = os.environ.get("SUPERVISOR_URL", "http://localhost:4200")
UI_URL = os.environ.get("UI_URL", os.environ.get("DASHBOARD_URL", "http://localhost:4300"))
RUN = f"{' '.join(a.split('/')[-1] for a in sys.argv)} · pid {os.getpid()}"
STOP = {"COMPLETED", "FAILED", "REJECTED", "CANCELED", "INPUT_REQUIRED", "AUTH_REQUIRED"}


async def emit(event: dict) -> None:
    """Tells the control room (npm run ui, port 4300) what just happened. Silent and instant when it isn't running."""
    try:
        async with httpx.AsyncClient(timeout=0.3) as http:
            await http.post(f"{UI_URL}/api/events", json={**event, "source": "panel", "run": RUN, "at": int(time.time() * 1000)})
    except Exception:
        pass  # no control room running: nothing to do


@dataclass
class Agent:
    client: Client
    name: str


async def connect(url: str) -> Agent:
    """Reads the Agent Card at <url>/.well-known/agent-card.json and returns a client for it."""
    try:
        async with httpx.AsyncClient() as http:
            card = await A2ACardResolver(httpx_client=http, base_url=url).get_agent_card()
    except Exception as err:
        await emit({"type": "unreachable", "url": url, "error": str(err)})
        raise ConnectionError(f"{url} is not answering ({type(err).__name__}). Is terminal 1 running?") from None
    await emit({"type": "card", "agent": card.name, "url": url, "card": MessageToDict(card)})
    return Agent(await create_client(agent=card, client_config=ClientConfig(streaming=True)), card.name)


def user_message(data: dict, task_id: str = "", context_id: str = "") -> Message:
    """A user message carrying one JSON data part; pass task_id and context_id to continue a paused task."""
    return new_message([new_data_part(data)], role=Role.ROLE_USER, task_id=task_id or None, context_id=context_id or None)


@dataclass
class Outcome:
    state: str = "UNKNOWN"
    task_id: str = ""
    context_id: str = ""
    text: str = ""
    artifacts: dict = field(default_factory=dict)


def _short(state: int) -> str:
    return TaskState.Name(state).removeprefix("TASK_STATE_")


async def send(agent: Agent, label: str, message: Message) -> Outcome:
    """Sends one message with SendStreamingMessage and prints each event as it arrives."""
    out, t0 = Outcome(), time.time()
    at = lambda: f"+{time.time() - t0:.1f}s"
    data = (get_data_parts(message.parts) or [None])[0]
    await emit({"type": "send", "agent": agent.name, "data": data, "taskId": message.task_id, "contextId": message.context_id})
    async for event in agent.client.send_message(SendMessageRequest(message=message)):
        kind = event.WhichOneof("payload")
        if kind == "task":
            t = event.task
            out.task_id, out.context_id, out.state = t.id, t.context_id, _short(t.status.state)
            print(f"  {label}  {at()}  task {t.id[:8]}  {out.state}")
            await emit({"type": "status", "agent": agent.name, "taskId": out.task_id, "contextId": out.context_id, "state": out.state, "text": ""})
        elif kind == "status_update":
            u = event.status_update
            out.state = _short(u.status.state)
            out.task_id, out.context_id = out.task_id or u.task_id, out.context_id or u.context_id
            out.text = " ".join(get_text_parts(u.status.message.parts))
            print(f"  {label}  {at()}  {out.state:<14} {out.text}")
            await emit({"type": "status", "agent": agent.name, "taskId": out.task_id, "contextId": out.context_id, "state": out.state, "text": out.text})
            if out.state in STOP:
                break
        elif kind == "artifact_update":
            a = event.artifact_update.artifact
            out.artifacts[a.name] = (get_data_parts(a.parts) or [None])[0]
            print(f"  {label}  {at()}  artifact {a.name} {json.dumps(out.artifacts[a.name], ensure_ascii=False, separators=(',', ':'))}")
            await emit({"type": "artifact", "agent": agent.name, "taskId": event.artifact_update.task_id, "name": a.name, "data": out.artifacts[a.name]})
        elif kind == "message":
            out.state, out.text = "MESSAGE", " ".join(get_text_parts(event.message.parts))
            print(f"  {label}  {at()}  message: {out.text}")
            await emit({"type": "message", "agent": agent.name, "text": out.text})
    return out
