from datetime import date, timedelta
from decimal import Decimal
import unittest

from backend.stock_review import StockReviewRun


DAY = date(2026, 12, 2)


def review_run(supplier, authorized_units=2):
    return StockReviewRun(sku="A", first_day=DAY, initial_stock=10,
                          authorized_units=authorized_units, supplier=supplier,
                          holding_cost_per_unit_day=Decimal("0.05"),
                          order_fixed_cost=Decimal("3.00"))


class ClosingStockReviewTests(unittest.TestCase):
    def test_authorized_shortfall_arrives_before_the_next_days_sales(self):
        submissions = []

        def accept(day, sku, quantity):
            submissions.append((day, sku, quantity))
            return quantity

        run = review_run(accept)
        tonight = run.run_day(demand=6)
        self.assertEqual((tonight.units_sold, tonight.closing_stock, tonight.holding_cost),
                         (6, 4, Decimal("0.20")))
        self.assertEqual((tonight.decision.orderQty, tonight.decision.pauseListing), (2, False))
        self.assertEqual(submissions, [(DAY, "A", 2)])
        self.assertEqual((tonight.submitted_units, tonight.accepted_units, tonight.delivered_units,
                          tonight.restock_fee), (2, 2, 0, Decimal("3.00")))

        tomorrow = run.run_day(demand=6)
        self.assertEqual((tomorrow.day, tomorrow.delivered_units, tomorrow.units_sold,
                          tomorrow.closing_stock, tomorrow.holding_cost),
                         (DAY + timedelta(days=1), 2, 6, 0, 0))

    def test_purchase_above_permission_stays_a_proposal(self):
        def unexpected_submission(*args):
            self.fail(f"Sent an unauthorized order: {args}")

        run = review_run(unexpected_submission, authorized_units=1)
        tonight = run.run_day(demand=6)
        self.assertEqual(tonight.decision.orderQty, 2)
        self.assertIsNone(tonight.submitted_units)
        self.assertIsNone(tonight.accepted_units)
        self.assertEqual(tonight.restock_fee, 0)
        tomorrow = run.run_day(demand=6)
        self.assertEqual((tomorrow.delivered_units, tomorrow.units_sold), (0, 4))

    def test_only_supplier_accepted_units_arrive_and_incur_a_fee(self):
        for accepted, fee, sales in ((0, 0, 4), (1, 3, 5)):
            with self.subTest(accepted=accepted):
                run = review_run(lambda day, sku, quantity: accepted)
                tonight = run.run_day(demand=6)
                self.assertEqual((tonight.submitted_units, tonight.accepted_units,
                                  tonight.restock_fee), (2, accepted, fee))
                tomorrow = run.run_day(demand=6)
                self.assertEqual((tomorrow.delivered_units, tomorrow.units_sold,
                                  tomorrow.restock_fee), (accepted, sales, 0))

    def test_close_pause_applies_after_todays_sales(self):
        run = review_run(lambda day, sku, quantity: 0)
        tonight = run.run_day(demand=6, stock_cancellation=True)
        self.assertEqual(tonight.units_sold, 6)
        self.assertTrue(tonight.decision.pauseListing)

        tomorrow = run.run_day(demand=3)
        self.assertEqual((tomorrow.units_sold, tomorrow.closing_stock), (0, 4))
        self.assertTrue(tomorrow.decision.pauseListing)

    def test_supplier_cannot_book_more_than_the_authorized_submission(self):
        replies = iter([3, 2])
        run = review_run(lambda day, sku, quantity: next(replies))
        with self.assertRaisesRegex(ValueError, "accepted units"):
            run.run_day(demand=6)

        tonight = run.run_day(demand=6)
        self.assertEqual((tonight.day, tonight.closing_stock, tonight.accepted_units),
                         (DAY, 4, 2))
