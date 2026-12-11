"""The Catalogue team's answer rule: retrieve the plan record, answer from it, cite it. Plain code, no model.

The Session 7 lesson in one file: never answer without a record to cite. No record -> NO_RECORD.
A question plan data can't answer -> OUT_OF_SCOPE. Two plans match -> an answer, but with low confidence.
"""
import json
import re
from pathlib import Path

PLANS = json.loads((Path(__file__).resolve().parent.parent / "data" / "plans.json").read_text())["plans"]
TARIFFS = [p for p in PLANS if p["category"] in ("prepaid", "postpaid")]

# The Session 7 scope guard: questions plan data can't answer, however good a citation looks.
SCOPE = [
    (r"\b(jio|airtel|vi|bsnl)\b", "Compares with another operator: plan data covers Vyom only."),
    (r"\bwill (the|it|they|there|prices?)\b|\bgo(ing)? up\b|\bnext (week|month|year)\b", "Asks about the future: plan data covers current plans only."),
    (r"\b(best|better|recommend|should (i|they|the customer))\b", "Asks for advice: the agent decides, the panel gives facts."),
    (r"\b(bill|account|balance|charged|refund)\b", "Asks about the customer's own account: that needs the billing system."),
]

# Which field the question asks about, first match wins. Default: the plan's data allowance.
FIELDS = [
    (r"\bafter\b", "data.after", "after the daily data"),
    (r"per day|a day|daily", "data.perDayGB", "GB a day"),
    (r"monthly|a month|per month", "data.monthlyGB", "GB a month"),
    (r"how long|valid|validity", "validityDays", "days"),
    (r"\b5g\b", "fiveG", "5G"),
    (r"price|cost", "priceINR", "rupees"),
]


def _value(plan: dict, path: str):
    value = plan
    for part in path.split("."):
        if not isinstance(value, dict) or part not in value:
            return None
        value = value[part]
    return value


def _retrieve(q: str) -> list[dict]:
    """Structured lookup, not search: a plan matches on its id, its full name, or its price (and prepaid/postpaid)."""
    numbers = {int(n) for n in re.findall(r"\d+", q.replace(",", ""))}
    category = "prepaid" if "prepaid" in q else "postpaid" if "postpaid" in q else None
    found = []
    for p in TARIFFS:
        if p["id"].lower() in q or p["name"].lower() in q:
            found.append(p)
        elif p["priceINR"] in numbers and (category is None or p["category"] == category):
            found.append(p)
    return found


def _sentence(plan: dict, field: str, unit: str) -> tuple[str, object]:
    value = _value(plan, field)
    if value is None and field == "data.perDayGB":  # postpaid plans count data by the month
        field, unit = "data.monthlyGB", "GB a month"
        value = _value(plan, field)
    if value is None:
        return "", None
    if field == "fiveG":
        return f"{plan['name']} {'includes' if value else 'does not include'} 5G.", value
    if field == "data.after":
        return f"After the daily data, {plan['name']} runs at {value}.", value
    if field == "validityDays":
        return f"{plan['name']} is valid for {value} days.", value
    if field == "priceINR":
        return f"{plan['name']} costs ₹{value}.", value
    return f"{plan['name']} gives {value:g} {unit}.", value


def answer(question: str) -> dict:
    q = question.lower()
    for pattern, reason in SCOPE:
        if re.search(pattern, q):
            return {"outcome": "OUT_OF_SCOPE", "reason": reason}

    plans = _retrieve(q)
    if not plans:
        return {"outcome": "NO_RECORD", "reason": "No plan record matches this question, so there is nothing to cite. The panel shows nothing rather than guess."}

    field, unit = next(((f, u) for pattern, f, u in FIELDS if re.search(pattern, q)), ("data.perDayGB", "GB a day"))
    sentences, citations = [], []
    for plan in plans:
        text, value = _sentence(plan, field, unit)
        if text:
            sentences.append(text)
            used = field if _value(plan, field) is not None else "data.monthlyGB"
            citations.append({"recordId": plan["id"], "version": plan["version"], "field": used, "value": value})
    if not citations:
        return {"outcome": "NO_RECORD", "reason": f"{plans[0]['id']} has no {field}, so there is nothing to cite."}

    if len(citations) > 1:
        return {"outcome": "ANSWER", "text": "Two plans match: " + " ".join(sentences),
                "citations": citations, "confidence": 0.55, "note": "Ambiguous: ask which plan the customer has."}
    return {"outcome": "ANSWER", "text": sentences[0], "citations": citations, "confidence": 0.9}
