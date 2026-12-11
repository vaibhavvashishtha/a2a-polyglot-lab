"""npm run ask -- <agent-url> '<json or a sentence>': a Python A2A client for ANY agent, whatever its stack.

Step 4: Python asks the Java Supervisor Agent to review an answer.
Step 5: send a question as plain text to the Plan Answer Agent; LangChain writes the sentence, the code checks it.
"""
import asyncio
import json
import sys

import httpx
from a2a.client import A2ACardResolver, ClientConfig, create_client
from a2a.helpers import new_data_part, new_message, new_text_part
from a2a.types import Role, SendMessageRequest, TaskState
from google.protobuf.json_format import MessageToDict


async def main(url: str, payload: dict | str) -> None:
    async with httpx.AsyncClient() as http:
        base, _, card_path = url.partition("/.well-known/")  # a full card URL works too (step 6)
        resolver = A2ACardResolver(httpx_client=http, base_url=base, **({"agent_card_path": "/.well-known/" + card_path} if card_path else {}))
        card = await resolver.get_agent_card()
    print(f"card: {card.name} {card.version} · skills: {', '.join(s.id for s in card.skills)}")

    client = await create_client(agent=card, client_config=ClientConfig(streaming=False))
    part = new_text_part(payload) if isinstance(payload, str) else new_data_part(payload)
    request = SendMessageRequest(message=new_message([part], role=Role.ROLE_USER))
    async for response in client.send_message(request):
        task = response.task
        state = TaskState.Name(task.status.state).removeprefix("TASK_STATE_")
        said = " ".join(p.text for p in task.status.message.parts if p.text)
        print(f"task {task.id[:8]} {state}  {said}")
        for m in task.history:
            if m.role == Role.ROLE_AGENT and m.parts and m.parts[0].text:
                print(f"  agent: {m.parts[0].text}")
        for artifact in task.artifacts:
            part = artifact.parts[0]
            shown = json.dumps(MessageToDict(part.data), ensure_ascii=False) if part.HasField("data") else part.text
            print(f"  artifact {artifact.name}: {shown}")
    await client.close()


if __name__ == "__main__":
    url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:4200"
    raw = sys.argv[2] if len(sys.argv) > 2 else '{"questionId": "D3", "text": "Vyom Unlimited 5G gives 75 GB a month.", "confidence": 0.9}'
    body = json.loads(raw) if raw.lstrip().startswith("{") else raw
    asyncio.run(main(url, body))
