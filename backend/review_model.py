"""Shared model contract for a closing review. All inputs and outputs are JSON data."""

from collections.abc import Callable

from backend.ordinary_demand import DEMAND_PROMPT, propose_demand


ReviewModel = Callable[[str, dict], dict]

REVIEW_PROMPT = """Review a seller's visible stock evidence. Return one JSON object:
{"records": [], "cited_records": [], "question": null}.
During phase "review", cite applicable Record versions by copying their exact "ref".
During "supplier_response", propose a supplier_moq Record only when the current response
explicitly rejects this SKU for reason below_moq and gives a minimum above the submission.
Use {"kind":"supplier_moq","claim":{"minimum":12},"evidence":["<current response id>"],
"confidence":"high","decision_impact":"<effect on future restocks>","falsifier":"<contrary evidence>"}.
Use the actual disclosed minimum. Acceptance or a bare rejection cannot establish an MOQ.
There is no seller question for the MOQ scenario. Python applies the stock policy and checks permission.""" + DEMAND_PROMPT


def propose_review(prompt: str, context: dict) -> dict:
    """Offline reference model for reproducible reviews; accepts the same visible input as an AI."""
    output = {"records": [], "cited_records": [], "question": None}
    if context["phase"] == "review":
        output["cited_records"] = [r["ref"] for r in context["records"]
                                   if r["kind"] in ("supplier_moq", "ordinary_demand")]
        demand = propose_demand(context)
        if demand:
            output["records"].append(demand)
    else:
        response = context["supplier_response"]
        if disclosed_minimum(response) is not None:
            output["records"].append({
                "kind": "supplier_moq", "claim": {"minimum": response["minimum"]},
                "evidence": [response["id"]], "confidence": "high",
                "decision_impact": "Compare the minimum purchase with skipping a below-minimum restock.",
                "falsifier": "The supplier accepts a smaller order or discloses a different minimum.",
            })
    return output


def disclosed_minimum(response: dict) -> int | None:
    minimum = response.get("minimum")
    if (response["accepted_units"] == 0 and response.get("reason") == "below_moq"
            and response.get("sku") == response["submitted_sku"]
            and type(minimum) is int and minimum > response["submitted_units"]):
        return minimum
    return None


def validated_moq_record(proposal: dict, event: dict) -> dict | None:
    minimum = disclosed_minimum(event)
    if (minimum is None or not isinstance(proposal, dict) or proposal.get("kind") != "supplier_moq"
            or proposal.get("claim") != {"minimum": minimum} or type(proposal["claim"]["minimum"]) is not int
            or proposal.get("evidence") != [event["id"]]):
        return None
    metadata = ("confidence", "decision_impact", "falsifier")
    if not all(isinstance(proposal.get(k), str) and proposal[k].strip() for k in metadata):
        return None
    return {**{key: proposal[key] for key in ("kind", "claim", *metadata)}, "evidence": [event],
            "valid_from": event["day"], "valid_until": None}
