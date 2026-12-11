"""Step 6: the Catalogue team's answer rule as a LangGraph graph. No A2A code here at all.

`langgraph dev` (a local LangSmith Agent Server) gives every assistant an A2A endpoint at /a2a/{assistant_id}
and an Agent Card at /.well-known/agent-card.json?assistant_id={assistant_id}. A2A needs a `messages` key in the state.
"""
import json
import sys
from pathlib import Path
from typing import Annotated, TypedDict

from langchain_core.messages import AIMessage, AnyMessage
from langgraph.graph import END, START, StateGraph
from langgraph.graph.message import add_messages

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "python-plans"))
import plan_answers  # noqa: E402  (the same rule the Python A2A agent uses)


class State(TypedDict):
    messages: Annotated[list[AnyMessage], add_messages]


def answer(state: State) -> dict:
    text = state["messages"][-1].content
    text = text if isinstance(text, str) else json.dumps(text)
    return {"messages": [AIMessage(content=json.dumps(plan_answers.answer(text), ensure_ascii=False))]}


graph = StateGraph(State).add_node("answer", answer).add_edge(START, "answer").add_edge("answer", END).compile()
