# Stock Availability Agent — design summary

Status: pre-build, agreed 2026-12-04. Event: 5 Dec 2026, hacking 10:00–16:30, submission 16:30, round-one judging 16:35, finals 19:00. Four people. TypeScript end to end.

Vocabulary lives in [GLOSSARY-MAP.md](../GLOSSARY-MAP.md).

## 1. Problem

An e-commerce seller sets a stock number on each listing. When it reaches zero the listing goes out of stock: buyers cannot order and the listing drops in search. When it is set too high the seller accepts orders it cannot fulfil and must cancel, which the marketplace penalises.

Both failures are invisible in the seller's own data, because **sales read as zero while the shutter is down**. A naive reading of the data says "nobody wanted it" when the truth is "we were closed."

## 2. What the agent does

It owns one narrow decision, per SKU, on days when a decision exists:

| Output | Meaning |
|---|---|
| `orderQty` | Units to order from the supplier today, 0 allowed |
| `pauseListing` | Take the listing off sale to avoid overselling |
| `question` | At most one question to the seller, or none |
| `records[]` | Context records it creates, updates or supersedes |

Pausing exists because ordering cannot help when the lead time exceeds the remaining runway. In that moment the seller has exactly two failures available — downtime (lost sales, no penalty) or oversell (cancelled orders, penalty points) — and the agent must choose.

## 3. How the agent improves

The agent writes **typed context records** for itself, during the run, from what it observes and what the seller answers. Each record carries a claim, its evidence window, a decision impact, a falsifier, a confidence and validity dates. Records can be superseded.

This is the whole mechanism. The agent is not fine-tuned; it accumulates structured, auditable, transferable context.

Three record families carry the demo:

| Family | Example claim |
|---|---|
| Demand pattern | "SKU-B sells on ~30% of days, 1–4 units — do not use a 7-day average" |
| Campaign effect | "This shop's 11.11 lift was 11×, ±4" |
| Seller constraint | "Supplier cap for SKU-C is 40 units per order" |

## 4. How improvement is measured

Four arms, identical model, tools, data and prompt — differing only in context:

| Arm | Sees |
|---|---|
| **Control** | Current state, constraints, its own last N decisions and outcomes. No durable records. |
| **Context** | Exactly the same, plus the records it wrote itself. |
| **Deterministic** | No language model at all. Learned parameters only. |
| **Oracle** | Knows true demand; same lead times and caps. The ceiling. |

Headline number:

```
gap closed = (control cost − context cost) ÷ (control cost − oracle cost)
```

The deterministic arm is the honesty check. If it matches or beats the context arm, the README says so.

The control arm deliberately gets its own recent history. "Context beats no context" is a weak claim; "durable structured records beat a rolling window of your own recent history" is the real one.

Five seeds per arm, because language-model decisions are stochastic and a single run proves nothing.

## 5. Variables

### World — generated, hidden from the agent

Per SKU: `base_rate`, `intermittency`, `dispersion`, `trend`, `weekly_amplitude`, `weekly_peak_days`, `monthly_amplitude`, `noise_sigma`, `campaign_sensitivity`, `initial_stock`, `lead_time_days`, `supplier_cap_per_order`.

Per shop: `horizon_start`, `horizon_end`, `campaigns[{date, lift_mean, lift_variance}]`, `lift_drift`, `pre_ramp_days`, `post_dip_days`, `post_dip_depth`.

Shocks: `supplier_miss`, `stock_damage`, `regime_change`.

### Observation — the only channel to the agent

Per day: `date`, campaign calendar (labelled as assumed dates), and per SKU `listing_stock_start`, `units_sold`, `cancellations[{reason}]`, `returns`, `listing_paused`, `data_quality_flags`, plus `seller_replies[]`.

Data quirks: `reporting_lag_days`, `missing_days`, `cancelled_counted_as_sales`, `returns_not_restocked`.

Never in the stream: true demand, true stock, generator parameters.

### Seller-provided — revealed only when asked

`supplier_cap`, `lead_time`, `max_days_of_cover`, `discontinued`, `autonomy_level`. The scripted seller answers only what is asked and returns "I don't know" for anything unscripted, so no information leaks for free.

### Marketplace rules — the Shopee case

| Rule | Value |
|---|---|
| NFR window | 7 days |
| NFR ≥10%, <30 non-fulfilled orders | 1 point |
| NFR ≥10%, ≥30 | 2 points |
| NFR ≥20%, <30 | 3 points |
| NFR ≥20%, ≥30 | 4 points |
| Campaign exclusion | ≥6 points |
| Account freeze | ≥15 points |
| New freeze rule, effective 21 Dec 2026 | NFR ≥20% in 2 of past 8 weeks **and** ≥10 non-fulfilled orders/week → 15 points |

### Cost model

`margin_per_unit`, `holding_cost_per_unit_day`, `order_fixed_cost`, `lost_margin_per_unit`. Oversell is **not** a cost — it is a constraint, capped at simulated NFR below 10%, with penalty points reported. Shopee's penalty is a step function on rates and counts, not a price, so a ringgit penalty would misrepresent it.

### Evaluation

`scenario_id`, `seed`, `arm`, `decision_points`, cost breakdown, 7-day rolling NFR, penalty points, listing downtime, gap closed, campaign-day error per campaign, questions asked, proposals above supplier cap, records created and superseded.

### Context assembly — pre-registered

Seven layers, hard cap, relevance-ordered, assembled by deterministic code rather than by the model. If the model chose what to load, the arms would differ in retrieval behaviour too and the comparison would be confounded.

## 6. Scenarios

Build all eight; run S1, S3 and S5 first.

| # | Name | Stresses | Honest expectation |
|---|---|---|---|
| S1 | Clean steady | Sanity | High gap closed |
| S2 | Intermittent | Estimation under sparsity | Moderate; naive baselines collapse |
| S3 | **Campaign transfer** | 9.9 → 11.11 → 12.12 | Headline; context beats control |
| S4 | Lift drift | Lift changes every campaign | Context advantage shrinks |
| S5 | **Regime break** | Permanent mid-run demand shift | Agent must supersede its own record; likely struggles |
| S6 | Reporting quirks | Lag, gaps, cancelled counted as sales | Data hygiene |
| S7 | Supply squeeze | Tight cap, long lead time | Forces pause decisions |
| S8 | **Adversarial** | Intermittent + campaigns + break + quirks | Expected to fail somewhere |

Demo world: one shop, three SKUs — steady, intermittent, campaign-sensitive — from 1 Jun to 4 Dec 2026, with SKU-C's stockout landing on the campaign. The demo ends on 4 Dec asking what listing stock to set for 12.12.

Scenario files and context-assembly rules are **pre-registered**: committed before the first evaluation run, with the commit hash cited in the README. Without this, the whole result is vulnerable to "you tuned the world until your agent won."

## 7. Build plan

Commit to Tier 2. Freeze scope at 12:30.

| Tier | Contents |
|---|---|
| 1 — Must | Simulator, estimator, policy, agent with records, four arms, 3 seeds, eval table, README |
| 2 — Should | 3 scenarios, 5 seeds, NFR and penalty points, capped context assembly, reset and snapshot |
| 3 — Nice | All 8 scenarios, data quirks, deeper seller Q&A, UI polish, recorded demo |

Schedule: 10:00–10:30 agree `types.ts`; 10:30–12:30 build Tier 1 and 2 core; 12:30 freeze scope; 13:00–15:00 integrate and run; 15:00–16:00 README and demo recording; 16:00–16:30 buffer.

Folder ownership, one person each: `sim/`, `estimator/` + `policy/`, `memory/` + `agent/`, `eval/` + `web/`.

Submission is a repo link only, judged cold at 16:35. Minimum: a README stating the mechanism, the numbers and the limits, plus one command that reproduces the comparison.

## 8. Evidence and limits

### Safe to claim

- Out-of-stock is a named, penalised seller-cancellation reason that feeds NFR — [art. 3631](https://seller.shopee.com.my/edu/article/3631), [art. 509](https://seller.shopee.com.my/edu/article/509).
- The NFR penalty schedule and the 21 Dec 2026 freeze rule are published — [art. 24028](https://seller.shopee.com.my/edu/article/24028), [announcement 1628](https://open.shopee.com/announcements/1628).
- ≥6 penalty points excludes a seller from marketing campaigns; ≥15 freezes the account — [art. 16059](https://seller.shopee.com.my/edu/article/16059/seller-penalty-points-system-faq).
- Shopee ships a restock-urgency tool, restricts it to selected sellers, and warns in its own documentation that it "may not match your actual stock situation during campaign periods due to surge in order volume" — [art. 24167](https://seller.shopee.com.my/edu/article/24167/about-my-inventory).
- Shopee's own warehouse system, MyStock, has been discontinued.
- Shopee's mass-update template already carries `Minimum Stock Threshold` and `Supplier Lead Time` columns.
- Business Insights "Sales" includes cancelled and refunded orders — [art. 26761](https://seller.shopee.com.my/edu/article/26761). A documented trap for anyone reading sales as demand.
- Of 13 Malaysian inventory tools surveyed, 8 offer a low-stock alert and 4 suggest a reorder quantity; none is described as handling censored demand or campaign spikes.

### Must not claim

- Any SEA or Malaysia stockout, oversell or lost-sales rate. None credible exists.
- That sellers feel this pain. No seller-side evidence was found; only buyer complaints.
- Campaign dates as officially published. No machine-readable calendar exists; ours are assumptions.
- That competitors do not handle censored demand. That is absence of evidence, not evidence of absence.

### The structural limit

The evaluation runs on a simulator we wrote. It shows the mechanism works under stated assumptions — not that it works on real demand. The mitigations are pre-registration, an adversarial scenario expected to fail, an oracle that bounds the result, and the deterministic arm.

## 9. Open decisions

- Cost model numbers — margin, holding cost, fixed order cost.
- Team split across the four folders.
- Which small fast model the agent arms use.
- The real order export, for a replay sanity check. No ground truth there, so it is a sanity check, not a score.
