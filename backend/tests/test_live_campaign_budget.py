import sqlite3
import unittest
from contextlib import closing
from types import SimpleNamespace
from unittest.mock import Mock

from backend.live_campaign_seed import CAP, RESERVATION, invoke, reserve


class CampaignBudgetTests(unittest.TestCase):
    def setUp(self):
        self.db = self.enterContext(closing(sqlite3.connect(":memory:")))
        self.db.execute("CREATE TABLE calls(id INTEGER PRIMARY KEY, hash, day, sku, phase,"
                        "cost INTEGER, response_id, input, cached, output, proposal)")
        self.context = dict(day="2026-06-01", sku="A", phase="review")

    def test_last_request_must_fit_even_if_all_usage_is_uncached(self):
        self.db.execute("INSERT INTO calls(cost) VALUES(?)", (CAP - RESERVATION + 1,))
        self.db.commit()
        with self.assertRaisesRegex(RuntimeError, "cap"):
            reserve(self.db, "new", self.context)
        self.assertEqual(self.db.execute("SELECT count(*) FROM calls").fetchone(), (1,))

    def test_settle_from_usage_and_resume_without_network(self):
        model = Mock()
        model.request.return_value = SimpleNamespace(
            id="example", status="completed",
            output_text='{"records":[],"cited_records":[],"question":null}',
            usage=SimpleNamespace(input_tokens=1000, output_tokens=10,
                                  input_tokens_details=SimpleNamespace(cached_tokens=100)))
        first = invoke(self.db, model, "prompt", self.context)
        self.assertEqual(invoke(self.db, None, "prompt", self.context), first)
        self.assertEqual(self.db.execute("SELECT cost FROM calls").fetchone(), (247500,))
        model.request.assert_called_once()
        with self.assertRaisesRegex(RuntimeError, "matching live response"):
            invoke(self.db, None, "different prompt", self.context)

    def test_keep_reservation_if_transport_fails_without_usage(self):
        model = Mock()
        model.request.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            invoke(self.db, model, "prompt", self.context)
        self.assertEqual(self.db.execute("SELECT cost,proposal FROM calls").fetchone(), (RESERVATION, None))
