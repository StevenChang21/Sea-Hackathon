"""Seller-visible ordinary-day demand evidence for a closing stock review."""

from datetime import date, timedelta
from fractions import Fraction
from math import ceil
from urllib.parse import unquote

from estimator import SalesDay, estimate


DEMAND_PROMPT = """
During "review" you may propose an ordinary_demand Record when dated visible sales
can inform a future ordinary restock. Cite exact sales observation IDs in "evidence".
Copy the minimum and maximum of the cited fully available days into
"claim":{"expected_range":[low,high]}. Sellouts give a lower bound; all-day
unavailability gives unknown demand. Neither is an exact observation.
Identify a decision the evidence could change after recent exact days expire:
"decision_impact":{"decision":"ordinary_restock","sku":"<current SKU>",
"closing_stock":0,"proposed_units":<mean exact units rounded up>}.
Here proposed_units is the initial policy proposal before supplier limits.
Include nonempty "confidence" and "falsifier". Cite applicable ordinary_demand
Record refs in "cited_records". Do not replace an existing demand Record here."""


def ordinary_demand_inputs(day: date, observation: dict, episodes: list, records: list):
    """Use the 14-day estimator window plus distinct dates retained by applicable Records."""
    retained = {row["day"]: row for record in records if record["kind"] == "ordinary_demand"
                for row in record["evidence"]}
    first_day = (day - timedelta(days=13)).isoformat()
    rows = retained.copy()
    for episode in episodes:
        row = episode["observation"]
        if row["day"] >= first_day:
            rows[row["day"]] = row
    rows[observation["day"]] = observation
    evidence = [rows[d] for d in sorted(rows)]
    history = [SalesDay(date.fromisoformat(row["day"]), row["units_sold"], row["available_all_day"])
               for row in evidence]
    result = estimate(history, day + timedelta(days=1), (),
                      retained_dates={date.fromisoformat(d) for d in retained})
    return evidence, history, result


def demand_impact(sku: str, exact_sales: list[int]) -> dict:
    # At zero closing stock with no remaining exact days, the unaided policy proposes zero.
    return {"decision": "ordinary_restock", "sku": sku, "closing_stock": 0,
            "proposed_units": ceil(Fraction(sum(exact_sales), len(exact_sales)))}


def propose_demand(context: dict) -> dict | None:
    if any(r["kind"] == "ordinary_demand" for r in context["records"]):
        return None
    observations = [ep["observation"] for ep in context["episodes"]] + [context["observation"]]
    exact = [row["units_sold"] for row in observations if row["available_all_day"]]
    if len(exact) < 3 or not any(exact):
        return None
    return {"kind": "ordinary_demand", "claim": {"expected_range": [min(exact), max(exact)]},
            "evidence": [row["id"] for row in observations], "confidence": "moderate",
            "decision_impact": demand_impact(context["sku"], exact),
            "falsifier": "Comparable ordinary days consistently fall outside the expected range."}


def validate_demand(proposal: dict, context: dict) -> dict:
    """Resolve opaque citations against what the model saw, then reconstruct supported facts."""
    for field, label in (("sku", "SKU"), ("run_id", "Run"), ("supplier_id", "supplier")):
        if field in proposal and proposal[field] != context[field]:
            raise ValueError(f"Ordinary demand proposal belongs to another {label}.")
    sources = {row["id"]: row for r in context["records"] if r["kind"] == "ordinary_demand"
               for row in r["evidence"]}
    for row in [ep["observation"] for ep in context["episodes"]] + [context["observation"]]:
        sources[row["id"]] = row
    refs = proposal.get("evidence")
    if not isinstance(refs, list) or not refs or not all(isinstance(ref, str) for ref in refs):
        raise ValueError("Ordinary demand requires dated sales citations.")
    evidence = {}
    for ref in refs:
        if ref not in sources:
            parts = [unquote(part) for part in ref.split("/")]
            if len(parts) == 5:
                if parts[0] != context["run_id"]:
                    raise ValueError("Ordinary demand citation belongs to another Run.")
                if parts[2] != context["sku"]:
                    raise ValueError("Ordinary demand citation belongs to another SKU.")
                if parts[3] > context["day"]:
                    raise ValueError("Ordinary demand citation is future-dated.")
            raise ValueError("Ordinary demand citation was not visible in this review.")
        row = sources[ref]
        evidence[row["day"]] = row
    exact = [row["units_sold"] for row in evidence.values() if row["available_all_day"]]
    bounds = proposal.get("claim")
    if (not exact or bounds != {"expected_range": [min(exact), max(exact)]}
            or any(type(n) is not int for n in bounds["expected_range"])):
        raise ValueError("Ordinary demand range lacks matching exact observations.")
    impact = demand_impact(context["sku"], exact)
    proposed = proposal.get("decision_impact")
    if (not impact["proposed_units"] or proposed != impact or type(proposed["proposed_units"]) is not int
            or type(proposed["closing_stock"]) is not int):
        raise ValueError("Ordinary demand proposal lacks a supported future restock decision impact.")
    if not all(isinstance(proposal.get(k), str) and proposal[k].strip() for k in ("confidence", "falsifier")):
        raise ValueError("Ordinary demand proposal needs confidence and a falsifier.")
    if any(r["kind"] == "ordinary_demand" for r in context["records"]):
        raise ValueError("An applicable ordinary demand inference already exists.")
    return {"kind": "ordinary_demand", "claim": bounds, "evidence": [evidence[d] for d in sorted(evidence)],
            "confidence": proposal["confidence"], "falsifier": proposal["falsifier"], "decision_impact": impact,
            "status": "active", "valid_from": context["day"], "valid_until": None}


def demand_records_from_review(output: dict, context: dict, discarded: list[str]) -> list[dict]:
    pending = []
    for proposal in output.get("records", []):
        if not isinstance(proposal, dict) or proposal.get("kind") != "ordinary_demand":
            continue
        try:
            if pending:
                raise ValueError("An ordinary demand Record is already pending at this close.")
            pending.append(validate_demand(proposal, context))
        except ValueError as exc:
            discarded.append(str(exc))
    return pending
