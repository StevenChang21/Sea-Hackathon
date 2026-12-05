"""Export the recorded seven-day supplier-cap replay for Live comparison."""

import json
from decimal import Decimal
from fractions import Fraction

from backend.memory_outcomes import SCENARIOS, matched_example, seller_question_counts


def daily_frames(run, margin):
    sold_margin = holding = fees = lost = Decimal(0)
    frames = []
    for index, (review, outcome, window) in enumerate(zip(
        run["reviews"], run["days"], run["score"]["windows"], strict=True
    )):
        sold_margin += review["units_sold"] * margin
        holding += Decimal(review["holding_cost"])
        fees += Decimal(review["restock_fee"])
        lost += sum(outcome["lost_units_by_sku"].values()) * margin
        questions = seller_question_counts(run["reviews"][:index + 1])
        citations = {f'{r["id"]}@{r["version"]}' for r in review["cited_records"]}
        records = [r for r in review["records_supplied"] if r["ref"] in citations]
        records += review["records_written"]
        record = next((r for r in records if r["kind"] == "supplier_cap"), None)
        estimate = review["demand_estimate"]["daily_mean"]
        frames.append({
            "date": review["day"], "sold": review["units_sold"], "received": review["delivered_units"],
            "closing": review["closing_stock"], "ordered": review["accepted_units"] or 0,
            "closingEstimate": float(Fraction(estimate)) if estimate is not None else None,
            "candidate": next((r["candidate_units"] for r in review["seller_relevance"]
                               if r["kind"] == "supplier_cap"), None),
            "answer": next((a["units"] for a in review["seller_answers"] if a["kind"] == "standing_cap"), None),
            "record": {"date": record["evidence"][0]["day"], "units": record["claim"]["maximum"],
                       "version": record["version"]} if record else None,
            "repeats": questions["repeats"], "opportunities": questions["later_opportunities"],
            "profit": str(sold_margin - holding - fees), "cost": str(holding + fees + lost),
            "holding": str(holding), "fees": str(fees), "lost": str(lost),
            "nfr": window["nfr"], "failed": window["non_fulfilled"], "orders": window["orders"],
            "windowStatus": window["status"],
        })
    return frames


def recorded_week():
    base = SCENARIOS["simple-cap"]
    week = {**base, "one_unit_buyers": (base["one_unit_buyers"] * 3)[:7]}
    pair = matched_example("judge-week-supplier-cap", settings=week)
    margin = Decimal(pair["world"]["rates_rm"]["unit_margin"])
    return {"worldId": pair["world_id"], "source": pair["model"],
            "judgeDemand": pair["world"]["one_unit_buyers"],
            **{arm: daily_frames(run, margin) for arm, run in pair["runs"].items()}}


if __name__ == "__main__":
    print(json.dumps(recorded_week(), indent=2))
