"""Export the matched, offline recordings used by Live comparison."""

import argparse
import json
from decimal import Decimal
from fractions import Fraction

from backend.memory_outcomes import SCENARIOS, matched_example, seller_question_counts


# Judge-side scenario inputs for 1–30 December. The opening days establish the
# seller story; the two busier stretches and the mid-month lull test the forecast.
DECEMBER_BUYERS = {
    "simple-cap": [
        60, 8, 42, 73, 13, 5, 29,
        18, 22, 37, 58, 96, 82, 47,
        21, 9, 4, 12, 38, 51, 24,
        15, 28, 55, 79, 62, 31, 17,
        16, 48,
    ],
    "simple-ordinary": [
        4, 5, 6, 5, 8, 9, 4,
        2, 3, 4, 7, 18, 10, 6,
        3, 2, 1, 3, 5, 7, 3,
        2, 3, 7, 11, 5, 3, 2,
        4, 5,
    ],
}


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
        demand_record = next((r for r in records if r["kind"] == "ordinary_demand"), None)
        forecast = review["forecast_units"]
        exact_mean = review["demand_estimate"]["daily_mean"]
        frames.append({
            "date": review["day"], "sold": review["units_sold"], "received": review["delivered_units"],
            "closing": review["closing_stock"], "ordered": review["accepted_units"] or 0,
            "closingEstimate": float(Fraction(forecast)) if forecast is not None else None,
            "fromSellout": forecast is not None and (exact_mean is None or Fraction(forecast) > Fraction(exact_mean)),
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
        if demand_record:
            frames[-1]["demandRecord"] = {"version": demand_record["version"],
                                           "range": demand_record["claim"]["expected_range"],
                                           "cited": demand_record["ref"] in citations}
    return frames


def recording(scenario, length, name):
    base = SCENARIOS[scenario]
    settings = {**base, "safety_stock_units": 2, "one_unit_buyers": DECEMBER_BUYERS[scenario][:length]}
    pair = matched_example(name, settings=settings)
    margin = Decimal(pair["world"]["rates_rm"]["unit_margin"])
    return {"worldId": pair["world_id"], "source": pair["model"],
            "judgeDemand": pair["world"]["one_unit_buyers"], "safetyStock": settings["safety_stock_units"],
            **{arm: daily_frames(run, margin) for arm, run in pair["runs"].items()}}


def recorded_week():
    return recording("simple-cap", 7, "judge-week-supplier-cap")


def recorded_months():
    return {name: recording("simple-" + name, 30, "month-simple-" + name) for name in ("cap", "ordinary")}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--months", action="store_true", help="Export both 30-day replays")
    monthly = parser.parse_args().months
    print(json.dumps(recorded_months() if monthly else recorded_week(), indent=2))
