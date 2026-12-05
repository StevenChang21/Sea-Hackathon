"""A one-SKU simulator fixture with a review at close and next-morning delivery."""

import json
from collections.abc import Callable
from dataclasses import asdict, dataclass
from datetime import date, timedelta
from decimal import Decimal

from estimator import SalesDay
from policy import Decision, StockState, decide


@dataclass(frozen=True)
class ClosingReview:
    day: date
    sku: str
    delivered_units: int
    units_sold: int
    closing_stock: int
    holding_cost: Decimal
    decision: Decision
    submitted_units: int | None
    accepted_units: int | None
    restock_fee: Decimal


class StockReviewSimulator:
    """Review one SKU with a one-day lead time. Authorization is a per-order unit limit.

    The supplier returns the whole units accepted from a submission, or zero for
    rejection. A proposal outside permission never reaches the supplier.
    """

    def __init__(self, *, sku: str, first_day: date, initial_stock: int, authorized_units: int,
                 supplier: Callable[[date, str, int], int], holding_cost_per_unit_day: Decimal,
                 order_fixed_cost: Decimal):
        self.sku = sku
        self.day = first_day
        self.stock = initial_stock
        self.authorized_units = authorized_units
        self.supplier = supplier
        self.holding_cost_per_unit_day = holding_cost_per_unit_day
        self.order_fixed_cost = order_fixed_cost
        self._incoming = 0
        self._paused = False
        self._history: list[SalesDay] = []

    def run_day(self, *, demand: int, stock_cancellation: bool = False) -> ClosingReview:
        """Post yesterday's receipt before selling, then review today's closing stock."""
        delivered = self._incoming
        opening_stock = self.stock + delivered
        paused = self._paused and delivered == 0
        sold = 0 if paused else min(opening_stock, demand)
        closing_stock = opening_stock - sold
        holding_cost = closing_stock * self.holding_cost_per_unit_day
        available = not paused and closing_stock > 0
        observation = SalesDay(self.day, sold, available_all_day=available)
        stock = StockState(closing_stock, listing_paused=paused,
                           stock_cancellation=stock_cancellation,
                           sellable_stock_confirmed=delivered > 0 and not stock_cancellation)
        decision = decide(self.day, [*self._history, observation], (), stock,
                          {"lead_time": 1, "supplier_cap": None}, at_close=True)

        submitted = decision.orderQty if 0 < decision.orderQty <= self.authorized_units else None
        accepted = None
        if submitted is not None:
            accepted = self.supplier(self.day, self.sku, submitted)
            if type(accepted) is not int or not 0 <= accepted <= submitted:
                raise ValueError("Supplier accepted units must be a whole quantity within the submission.")
        fee = self.order_fixed_cost if accepted else Decimal(0)
        review = ClosingReview(self.day, self.sku, delivered, sold, closing_stock, holding_cost,
                               decision, submitted, accepted, fee)
        self._history.append(observation)
        self._paused = decision.pauseListing
        self.stock = closing_stock
        self._incoming = accepted or 0
        self.day += timedelta(days=1)
        return review


if __name__ == "__main__":
    simulator = StockReviewSimulator(
        sku="A", first_day=date(2026, 12, 2), initial_stock=10, authorized_units=2,
        supplier=lambda day, sku, units: units, holding_cost_per_unit_day=Decimal("0.05"),
        order_fixed_cost=Decimal("3.00"))
    for demand in (6, 6):
        print(json.dumps(asdict(simulator.run_day(demand=demand)), default=str))
