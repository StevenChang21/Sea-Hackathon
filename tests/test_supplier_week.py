import json
import unittest
from pathlib import Path

from backend.supplier_week import recorded_week


class SupplierWeekTests(unittest.TestCase):
    def test_bundled_replay_matches_the_simulator_and_presenter_script(self):
        asset = Path(__file__).resolve().parents[1] / "frontend/src/supplierWeek.json"
        week = recorded_week()
        self.assertEqual(week, json.loads(asset.read_text()))
        control, context = week["control"], week["context"]
        self.assertEqual(week["judgeDemand"], [60, 8, 42, 60, 8, 42, 60])
        self.assertEqual([i for i, (c, a) in enumerate(zip(control, context))
                          if c["repeats"] > a["repeats"]][0], 2)
        self.assertEqual(context[2]["record"], {"date": "2026-12-01", "units": 15, "version": 1})
        for arm, repeats in ((control, 2), (context, 0)):
            self.assertEqual(len(arm), 7)
            self.assertEqual([day["closingEstimate"] for day in arm], [60, 34, 25, 42, 8, 8, None])
            self.assertEqual(arm[3]["sold"], 22)
            self.assertTrue(all(day["nfr"] is None for day in arm[:-1]))
            final = arm[-1]
            self.assertEqual((final["profit"], final["cost"]), ("759.75", "640.25"))
            self.assertEqual((final["failed"], final["orders"], final["nfr"]), (0, 156, 0))
            self.assertEqual((final["repeats"], final["opportunities"]), (repeats, 4))
