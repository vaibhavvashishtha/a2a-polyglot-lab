"""Step 5: LangChain writes the sentence the care agent reads. The code checks it; the model never decides.

The Session 7 rule again: the model's words are a claim, the record is the evidence. Every number in the
model's sentence must be a value from a cited record, or the answer goes to a supervisor (confidence 0.4).

OpenRouter only. The key comes from the environment (OPENROUTER_API_KEY, or the lab VM's Claude Code setup when
ANTHROPIC_BASE_URL points at OpenRouter). Nothing is printed or stored. No key: the template sentence is kept.
LangSmith tracing turns on only if you set LANGSMITH_TRACING=true and your own LANGSMITH_API_KEY.
"""
import os
import re

from pydantic import BaseModel, Field

import plan_answers

MODEL = os.environ.get("PLANS_MODEL", "anthropic/claude-sonnet-4.6")
BY_ID = {p["id"]: p for p in plan_answers.PLANS}


class Sentence(BaseModel):
    text: str = Field(description="One short sentence a care agent can read in three seconds")


def _openrouter_key() -> str | None:
    if os.environ.get("OPENROUTER_API_KEY"):
        return os.environ["OPENROUTER_API_KEY"]
    if "openrouter.ai" in os.environ.get("ANTHROPIC_BASE_URL", ""):
        return os.environ.get("ANTHROPIC_AUTH_TOKEN") or os.environ.get("ANTHROPIC_API_KEY")
    return None


def unsupported_numbers(text: str, citations: list[dict]) -> list[str]:
    """Numbers in the sentence that no cited value, plan price or plan name supports."""
    allowed = set()
    for c in citations:
        plan = BY_ID[c["recordId"]]
        for v in (c["value"], plan.get("priceINR")):
            if isinstance(v, (int, float)) and not isinstance(v, bool):
                allowed.add(float(v))
        allowed.update(float(n) for n in re.findall(r"\d+(?:\.\d+)?", f"{plan['name']} {c['value']}"))
    rest = re.sub(r"\b[2-5]G\b", " ", text.replace(",", ""))
    return [n for n in re.findall(r"\d+(?:\.\d+)?", rest) if float(n) not in allowed]


def write_with_llm(question: str, result: dict, context_id: str) -> str:
    from langchain_openai import ChatOpenAI

    # OpenRouter speaks the OpenAI API, so LangChain's ChatOpenAI works with a different base_url.
    # A short timeout and one retry: the caller owns retries, not this agent.
    llm = ChatOpenAI(model=MODEL, temperature=0, api_key=_openrouter_key(), timeout=20, max_retries=1,
                     base_url=os.environ.get("OPENROUTER_BASE_URL", "https://openrouter.ai/api/v1"))
    facts = "; ".join(f"{BY_ID[c['recordId']]['name']} ({c['recordId']}): {c['field']} = {c['value']}" for c in result["citations"])
    # thread_id = the A2A contextId, so LangSmith groups every turn of this A2A conversation together.
    out = llm.with_structured_output(Sentence, method="json_schema").invoke(
        [("system", "Answer the care agent's question in one short sentence. Use only these facts and add no other numbers: " + facts),
         ("user", question)],
        config={"run_name": "plan-compose", "metadata": {"thread_id": context_id, "a2a_context_id": context_id}},
    )
    return out.text


def write(question: str, result: dict, context_id: str) -> tuple[dict, str]:
    if not _openrouter_key():
        return result, "the template (no OpenRouter key in this shell)"
    text = write_with_llm(question, result, context_id)
    bad = unsupported_numbers(text, result["citations"])
    if bad:  # the model added a number no record supports: keep its words, but a supervisor must check them
        return {**result, "text": text, "confidence": 0.4,
                "note": f"The sentence says {', '.join(bad)}, which no cited record supports."}, f"LangChain + OpenRouter ({MODEL}), check failed"
    return {**result, "text": text}, f"LangChain + OpenRouter ({MODEL}), checked against the record"
