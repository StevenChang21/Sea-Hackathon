import json
import unittest
from datetime import date
from decimal import Decimal
from tempfile import TemporaryDirectory
from pathlib import Path

from backend.memory_replay import capture_day
from backend.stock_review import StockReviewSimulator
from backend.supplier_week import recorded_months, recorded_week


class SupplierWeekTests(unittest.TestCase):
    def test_both_agents_restock_after_the_first_week(self):
        month = recorded_months()["cap"]
        for arm in ("control", "context"):
            self.assertGreater(sum(d["ordered"] for d in month[arm][7:]), 0)
            self.assertTrue(all(0 < d["ordered"] <= 15 for d in month[arm] if d["closing"] == 0))
            self.assertEqual([d["received"] for d in month[arm][1:]], [d["ordered"] for d in month[arm][:-1]])

    def test_identical_sellouts_hide_different_buyer_counts_from_both_agents(self):
        def run(arm, buyers, store):
            sim = StockReviewSimulator(sku="A", arm=arm, first_day=date(2026, 12, 1),
                initial_stock=0, safety_stock_units=2, authorized_units=20, history_days=1,
                supplier=lambda _day, _sku, units: units, holding_cost_per_unit_day=Decimal(".05"),
                order_fixed_cost=Decimal("3"), run_id="matched", record_path=store)
            return [capture_day(sim, demand=d) for d in buyers]

        for arm in ("control", "context"):
            with TemporaryDirectory() as folder:
                first = run(arm, [90, 80, 70], Path(folder) / "first.db")
                second = run(arm, [900, 800, 700], Path(folder) / "second.db")
            self.assertEqual(first, second)  # Includes forecasts, decisions and every model input.
            self.assertIsNone(first[0]["demand_estimate"]["daily_mean"])
            self.assertEqual(first[0]["accepted_units"], 2)
            self.assertEqual((first[1]["units_sold"], first[1]["accepted_units"]), (2, 4))
            self.assertEqual((first[2]["units_sold"], first[2]["accepted_units"]), (4, 6))

    def test_bundled_replay_matches_the_simulator_and_presenter_script(self):
        asset = Path(__file__).resolve().parents[1] / "frontend/src/supplierWeek.json"
        week = recorded_week()
        self.assertEqual(week, json.loads(asset.read_text()))
        control, context = week["control"], week["context"]
        self.assertEqual(week["judgeDemand"], [60, 8, 42, 73, 13, 5, 29])
        self.assertEqual([i for i, (c, a) in enumerate(zip(control, context))
                          if c["repeats"] > a["repeats"]][0], 2)
        self.assertEqual(context[2]["record"], {"date": "2026-12-01", "units": 15, "version": 1})
        for arm, repeats in ((control, 3), (context, 0)):
            self.assertEqual(len(arm), 7)
            self.assertEqual([day["closingEstimate"] for day in arm], [60, 34, 25, 42, 13, 9, 11])
            self.assertEqual(arm[3]["sold"], 22)
            self.assertTrue(all(day["nfr"] is None for day in arm[:-1]))
            final = arm[-1]
            self.assertEqual((final["profit"], final["cost"]), ("781.50", "368.50"))
            self.assertEqual((final["failed"], final["orders"], final["nfr"]), (0, 161, 0))
            self.assertEqual((final["repeats"], final["opportunities"]), (repeats, 5))

    def test_monthly_replays_match_the_simulator_and_keep_full_calendar_dates(self):
        asset = Path(__file__).resolve().parents[1] / "frontend/src/supplierMonths.json"
        months = recorded_months()
        self.assertEqual(months, json.loads(asset.read_text()))
        for recording in months.values():
            dates = [f"2026-12-{n:02d}" for n in range(1, 31)]
            self.assertEqual([d["date"] for d in recording["control"]], dates)
            self.assertEqual([d["date"] for d in recording["context"]], dates)
        cap, demand = months["cap"], months["ordinary"]
        self.assertEqual(recorded_week()["judgeDemand"], cap["judgeDemand"][:7])
        for replay, total in ((cap, 1100), (demand, 157)):
            buyers = replay["judgeDemand"]
            self.assertEqual(len(buyers), 30)
            self.assertEqual(sum(buyers), total)
            self.assertGreaterEqual(len(set(buyers)), 10)
            self.assertEqual(len({tuple(buyers[i:i+7]) for i in (0, 7, 14, 21)}), 4)
        for arm in ("control", "context"):
            self.assertEqual(cap[arm][-1]["profit"], "2281.85")
            self.assertEqual(cap[arm][-1]["nfr"], 0)
            self.assertEqual(cap[arm][-1]["orders"], 105)
        self.assertEqual([demand[a][3]["ordered"] for a in ("control","context")], [6, 5])
        self.assertTrue(demand["context"][3]["demandRecord"]["cited"])
        self.assertEqual([demand[a][-1]["profit"] for a in ("control","context")], ["595.55", "603.65"])
