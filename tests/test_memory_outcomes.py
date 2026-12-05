import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory

from backend.memory_replay import replay_example


class FrozenReviewTests(unittest.TestCase):
    def test_dropping_only_the_demand_version_changes_the_estimate_and_can_leave_the_order_equal(self):
        for minimum, expected_orders in ((0, [4, 5]), (12, [12, 12])):
            with self.subTest(minimum=minimum):
                replay = replay_example(minimum)
                kept, omitted = (replay[k] for k in ("with_record", "without_record"))
                self.assertEqual([r["demand_estimate"]["daily_mean"] for r in (kept, omitted)], ["5", "6"])
                self.assertEqual([r["submitted_units"] for r in (kept, omitted)], expected_orders)
                self.assertEqual(kept["observation"], omitted["observation"])
                target = replay["target_ref"]
                self.assertEqual([row for row in kept["records_supplied"] if row["ref"] != target],
                                 omitted["records_supplied"])
                self.assertEqual(kept["model_calls"][0]["input"]["episodes"],
                                 omitted["model_calls"][0]["input"]["episodes"])
                target_id, version = target.rsplit("@", 1)
                citation = {"id": target_id, "version": int(version)}
                self.assertIn(citation, kept["cited_records"])
                self.assertNotIn(citation, omitted["cited_records"])
                self.assertFalse(kept["decision"]["pauseListing"])


    def test_kept_branch_reproduces_the_ongoing_review_without_writing_or_contacting_its_supplier(self):
        from backend.memory_replay import RATES, replay_close
        from backend.stock_review import StockReviewSimulator

        with TemporaryDirectory() as folder:
            sim = StockReviewSimulator(sku="A", first_day=date(2026, 12, 1), initial_stock=25,
                                       authorized_units=30, history_days=2, arm="context",
                                       record_path=Path(folder) / "source.db",
                                       supplier=lambda *args: self.fail("Live submission during replay"), **RATES)
            for demand in (4, 5, 6):
                original = sim.run_day(demand=demand)
            record, = original.records_written
            class LiveClient:
                def __deepcopy__(self, memo):
                    raise AssertionError("Replay copied the live client")

                def __call__(self, *args):
                    raise AssertionError("Replay called the live model")

            sim.model = LiveClient()
            fixture_model = lambda *_: {"records": [], "cited_records": []}
            supplier = lambda day, sku, units: units
            replay = replay_close(sim, demand=6, target_ref=record["ref"], simulated_supplier=supplier,
                                  offline_model=fixture_model)
            self.assertEqual((sim.day, sim.stock), (date(2026, 12, 4), 10))
            self.assertEqual(sim.store.applicable(sim.run_id, sim.supplier_id, sim.sku, sim.day), [record])
            self.assertIsInstance(sim.model, LiveClient)
            sim.supplier = supplier
            sim.model = fixture_model
            expected = sim.run_day(demand=6)
            kept = replay["with_record"]
            self.assertEqual(kept["demand_estimate"]["daily_mean"], str(expected.demand_estimate.daily_mean))
            self.assertEqual(kept["decision"]["orderQty"], expected.decision.orderQty)
            self.assertEqual(kept["decision"]["pauseListing"], expected.decision.pauseListing)
            self.assertEqual(kept["accepted_units"], expected.accepted_units)
            self.assertEqual(kept["available_records"][0]["version"], 1)
            self.assertEqual(kept["cited_records"], [])


class MatchedOutcomeTests(unittest.TestCase):
    def test_complete_moq_pair_earns_the_same_profit_despite_different_submissions(self):
        from backend.memory_outcomes import matched_example

        pair = matched_example("simple-moq")
        control, context = (pair["runs"][arm] for arm in ("control", "context"))
        self.assertNotEqual(control["run_id"], context["run_id"])
        self.assertEqual(pair["status"], "Tie")
        self.assertEqual(pair["context_minus_control_profit_rm"], "0.00")
        for run, expected in ((control, [1, 12]), (context, [12])):
            self.assertEqual(len(run["reviews"]), 7)
            self.assertEqual(len(run["days"]), 7)
            self.assertEqual(run["score"]["profit_rm"], "69.15")
            self.assertEqual(run["score"]["total_cost"], "10.85")
            self.assertEqual(run["score"]["windows"][-1]["orders"], 16)
            self.assertEqual(run["score"]["status"], "Eligible")
            self.assertEqual(run["reviews"][0]["records_supplied"], [])
            self.assertEqual([a["submitted_units"] for a in run["reviews"][1]["attempts"]], expected)
            self.assertEqual(run["days"][1]["restock_orders"], 1)
        self.assertTrue(all(not r["records_supplied"] for r in control["reviews"]))

    def test_run_retains_the_first_breach_after_its_next_window_recovers(self):
        from backend.memory_outcomes import matched_example

        pair = matched_example("simple-guardrail")
        self.assertEqual((pair["status"], pair["affected_arms"]), ("Breach", ["control", "context"]))
        for run in pair["runs"].values():
            windows = run["score"]["windows"]
            self.assertEqual([w["status"] for w in windows[:6]], ["Awaiting full window"] * 6)
            self.assertEqual([(w["non_fulfilled"], w["orders"], w["status"]) for w in windows[6:]],
                             [(1, 10, "Breach"), (0, 10, "Within limit")])
            self.assertEqual(run["days"][0]["lost_units_by_sku"], {"A": 11})
            self.assertEqual([o["units"] for o in run["failed_buyer_orders"]], [11])
            self.assertTrue(run["reviews"][0]["observation"]["stock_cancellation"])
            self.assertTrue(run["reviews"][0]["decision"]["pauseListing"])
            self.assertEqual(run["reviews"][0]["units_sold"], 9)
            for review in run["reviews"]:
                for call in review["model_calls"]:
                    self.assertNotIn("non_fulfilled_orders", str(call["input"]))

    def test_count_repeats_against_later_relevant_reviews_after_a_dated_seller_reply(self):
        from backend.memory_outcomes import matched_example

        pair = matched_example("simple-cap")
        for arm, repeats in (("control", 1), ("context", 0)):
            run = pair["runs"][arm]
            counts = run["seller_questions"]
            self.assertEqual((counts["repeats"], counts["later_opportunities"]), (repeats, 1))
            fact = counts["by_fact"]["supplier/supplier/A/supplier_cap"]
            self.assertEqual((fact["repeats"], fact["later_opportunities"]), (repeats, 1))
            self.assertEqual(fact["later_review_dates"], ["2026-12-03"])
            self.assertEqual(run["reviews"][1]["seller_relevance"], [])
            self.assertEqual([r["accepted_units"] for r in run["reviews"]], [15, None, 15])

    def test_report_retains_the_context_loss_and_the_decision_cost_components(self):
        from backend.memory_outcomes import matched_example

        pair = matched_example("simple-ordinary")
        self.assertEqual((pair["status"], pair["context_minus_control_profit_rm"]), ("Control win", "-4.95"))
        for arm, expected in (("control", ("163.80", "21.20", "5", "15", "1.20")),
                              ("context", ("158.85", "26.15", "10", "15", "1.15"))):
            score = pair["runs"][arm]["score"]
            self.assertEqual(tuple(score[k] for k in ("profit_rm", "total_cost", "lost_margin", "order_cost",
                                                       "holding_cost")), expected)


class MemoryOutcomeCommandTests(unittest.TestCase):
    def test_cli_displays_a_frozen_comparison_and_writes_complete_offline_pairs(self):
        import gzip
        import json
        import subprocess
        import sys

        with TemporaryDirectory() as folder:
            replay = subprocess.run([sys.executable, "-m", "backend.memory_outcomes", "replay"],
                                    capture_output=True, text=True, check=True)
            self.assertIn("Without Record", replay.stdout)
            output = Path(folder) / "pairs.json"
            run = subprocess.run([sys.executable, "-m", "backend.memory_outcomes", "compare",
                                  "--scenario", "all", "--output", str(output)],
                                 capture_output=True, text=True, check=True)
            self.assertIn("simple-ordinary", run.stdout)
            evidence = json.loads(output.read_text())
            self.assertEqual(evidence["source"], "offline fixture model")
            self.assertEqual(len(evidence["pairs"]), 4)
            compressed = Path(folder) / "pairs.json.gz"
            subprocess.run([sys.executable, "-m", "backend.memory_outcomes", "compare", "--scenario", "all",
                            "--output", str(compressed)], capture_output=True, check=True)
            self.assertEqual(gzip.decompress(compressed.read_bytes()), output.read_bytes())
            for pair in evidence["pairs"]:
                self.assertEqual(pair["runs"]["control"]["world_id"], pair["runs"]["context"]["world_id"])
