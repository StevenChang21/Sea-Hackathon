# Scenarios — stage 1

Pre-registered. Commit these files **before any evaluation code exists**, and cite the commit hash in the README. This is the defence against "you tuned the world until your agent won."

This file supersedes the variable list in [design-summary.md](../docs/design-summary.md) §5, which was the full design. Stage 1 is deliberately smaller.

## Stage-1 variable set

### World — hidden from the agent

Per SKU:

| Variable | Meaning |
|---|---|
| `demand_probability` | Probability a day has any demand at all. 1.0 = every day. |
| `mean_when_demand` | Mean units on a day that has demand. Expected daily demand is the product of the two. |
| `campaign_sensitivity` | How much the SKU responds to a campaign. 0 ignores it, 1 takes the full lift. |
| `lead_time_days` | Fixed days between ordering and units becoming sellable. |
| `initial_stock` | Listing stock on day one. |
| `margin_per_unit` | Revenue minus cost of goods, in ringgit. |

Per shop:

| Variable | Meaning |
|---|---|
| `noise_sigma` | Lognormal noise applied to daily demand. |
| `campaigns` | Campaign dates. Single-day events in stage 1. **Assumptions, not published facts.** |
| `campaign_lift` | Shop-level multiplier. A SKU's lift is `1 + (campaign_lift − 1) × campaign_sensitivity`. |

Events:

| Variable | Meaning |
|---|---|
| `exogenous_stockout` | A forced stockout window, so censored data exists regardless of agent quality. |
| `regime_change` | A permanent step change in `mean_when_demand` from a given day. |

### Observation — the only channel to the agent

Per day: `date`, the campaign calendar, and per SKU `listing_stock_start`, `units_sold`, `cancellations[{reason}]`, `listing_paused`. Listing history indicates whether checkout was available for the full selling day. Receipts and stock corrections report confirmed sellable units. Seller replies appear in `seller_replies[]`.

**Never in the stream:** `demand_probability`, `mean_when_demand`, `campaign_sensitivity`, `noise_sigma`, `campaign_lift`, true demand, true stock.

### Seller-provided — revealed only when asked

Lead time and `supplier_cap` per SKU. The scripted seller answers only what is asked and returns "I don't know" for anything unscripted, so no information leaks for free.

### Cost model

`holding_cost_per_unit_day`, `order_fixed_cost`. Lost margin equals `margin_per_unit`. Oversell is **not** a cost — it is a constraint, capped at NFR below 10%, with penalty points reported.

## The three demo SKUs

| | A — Steady | B — Intermittent | C — Campaign-sensitive |
|---|---|---|---|
| `demand_probability` | 1.0 | 0.3 | 1.0 |
| `mean_when_demand` | 6 | 4 | 2 |
| Expected daily demand | 6.0 | 1.2 | 2.0 |
| `campaign_sensitivity` | 0.3 | 0.0 | 1.0 |
| Campaign-day demand | ~26 | ~1.2 | ~24 |
| `lead_time_days` | 5 | 7 | 10 |
| `initial_stock` | 40 | 12 | 15 |
| `margin_per_unit` | RM 12 | RM 25 | RM 40 |
| `supplier_cap` | 120 | 60 | 40 |

Why these three:

- **A** is the sanity check. If the agent cannot estimate a steady series, nothing else matters.
- **B** is the hard estimation case. A 7-day average invents demand on zero days and over-orders.
- **C** is where the money is lost, and where reacting is too late. Its 10-day lead time against a 24-unit campaign spike means the decision must be made well before the campaign.

## Scenarios

| File | Campaigns | Events | What it stresses |
|---|---|---|---|
| `S1-clean-steady.json` | none | none | Estimator sanity on plain demand |
| `S3-campaign-transfer.json` | 9.9, 11.11, 12.12 | SKU-C forced out of stock 9–11 Nov | Learning this shop's campaign lift, then applying it to 12.12 |
| `S5-regime-break.json` | 9.9, 11.11, 12.12 | S3's stockout, plus SKU-A steps from 6 to 15 units/day on 29 Sep | Whether the agent notices its own record is stale and supersedes it |

S3 carries the headline. S5 carries the honesty case. S1 is the control.

## Deferred to stage 2

Weekly and monthly seasonality, trend, dispersion, lift drift and variance, pre-campaign ramp and post-campaign dip, supplier misses, stock damage, reporting lag, missing days, cancelled orders counted as sales, returns not restocked, minimum order quantity, seller budget cap, price and discount changes.

Each is real. None is needed to test whether the context mechanism changes a decision.
