"""Deterministic arm for a single SKU. Call decide at a decision point."""

from collections import Counter
from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass, field
from datetime import date, timedelta
from math import ceil

from estimator import SalesDay, estimate, learn_campaign_lift


@dataclass(frozen=True)
class StockState:
    """Opening listing stock includes receipts already posted today.

    confirmed_inbound contains outstanding (arrival day, units) pairs only.
    stock_cancellation means an unresolved seller-visible stock-related cancellation.
    sellable_stock_confirmed means a receipt or correction since the risk arose.
    confirmed_sellable_units is the seller's current opening total after receipts
    and corrections. Supply None when the count is unavailable or out of date.
    """

    listing_stock: int
    listing_paused: bool = False
    stock_cancellation: bool = False
    sellable_stock_confirmed: bool = False
    confirmed_inbound: tuple[tuple[date, int], ...] = ()
    confirmed_sellable_units: int | None = None


@dataclass(frozen=True)
class Decision:
    orderQty: int
    pauseListing: bool
    question: str | None
    reason: str
    unchecked_cap: bool = False
    unknown_campaign_lift: bool = False
    records: list = field(default_factory=list)
    unknown_sellable_stock: bool = False


def decide(
    day: date,
    history: Sequence[SalesDay],
    campaigns: Collection[date],
    stock: StockState,
    seller_replies: Mapping[str, int | None],
) -> Decision:
    """Use one SKU's observed history and disclosed replies. None is an explicit unknown.

    A confirmed arrival on decision day is scheduled for opening. A missed
    delivery must be removed from outstanding confirmations by the simulator.
    pauseListing is the desired listing pause state.
    """
    inbound = Counter()
    for arrival, units in stock.confirmed_inbound:
        inbound[arrival] += units

    count = stock.confirmed_sellable_units
    has_sellable_units = count > 0 if count is not None else stock.sellable_stock_confirmed
    if stock.listing_paused:
        pause = not has_sellable_units
    else:
        unresolved_risk = stock.stock_cancellation and not has_sellable_units and inbound[day] == 0
        pause = stock.listing_stock > 0 and (count == 0 or unresolved_risk)

    lead = seller_replies.get("lead_time")
    question = next((key for key in ("lead_time", "supplier_cap") if key not in seller_replies), None)
    if count is None and stock.stock_cancellation:
        return Decision(0, pause, question, "unknown sellable stock", unknown_sellable_stock=True)
    if lead is None:
        return Decision(0, pause, question, "unknown lead time")
    if question:
        return Decision(0, pause, question, "awaiting supplier cap")
    cap = seller_replies["supplier_cap"]
    demand = estimate(history, day, campaigns)
    if demand.daily_mean is None:
        return Decision(0, pause, None, "insufficient demand evidence", unchecked_cap=cap is None)

    lift = learn_campaign_lift(history, day, campaigns)
    projected = stock.listing_stock if count is None else count
    needed = 0
    unknown_lift = False
    for offset in range(2 * lead):
        selling_day = day + timedelta(days=offset)
        campaign = selling_day in campaigns
        unknown_lift |= campaign and lift is None
        projected += inbound[selling_day]
        projected -= demand.expected_units(campaign=campaign, lift=lift)
        if offset < lead:
            # Sales lost before arrival cannot become backorders.
            projected = max(0, projected)
        else:
            # The order must cover the largest shortfall before any later receipts.
            needed = max(needed, -projected)

    quantity = ceil(needed)
    if cap is not None:
        quantity = min(quantity, cap)
    return Decision(quantity, pause, None, "lead-time coverage", cap is None, unknown_lift)
