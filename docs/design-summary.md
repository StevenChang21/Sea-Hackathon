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

### Demand estimation and stock policy

For each SKU, take the mean of reliable, fully available, non-campaign days in the trailing 14 calendar days. Include observed zeros on eligible days. Exclude paused, stocked-out, missing and unreliable days. Report the eligible day count and the observed minimum and maximum daily sales. One eligible day gives a point estimate only. Zero eligible days gives “insufficient evidence.” For a campaign date, accept a SKU-specific lift as an input. The deterministic arm learns it from usable observations. The context arm can supply it from a retrieved record. If lift is unknown, return the ordinary-day estimate and flag the unknown lift.

The deterministic arm asks the scripted seller for lead time and supplier cap before its first restock. Hold the order until lead time is known. If the seller explicitly cannot give a cap, allow a proposal and flag the unchecked cap. Project sellable stock at arrival from expected demand and confirmed inbound deliveries. Target the following lead time’s expected demand. Order the positive shortfall rounded up to whole units, subject to the disclosed per-order cap. An order placed December 2 with a ten-day lead time arrives at opening on December 12.

Pause when a listing still accepts orders, seller-visible evidence indicates it cannot fulfil them, and replenishment will come too late. A listing already blocking checkout at zero needs no additional pause. Resume after a visible receipt or stock correction confirms sellable units.

For damaged-stock recovery, size the restock from the seller's current count of sellable units, including receipts already posted. A confirmed zero starts the calculation at zero. While the count is unknown, return a zero order with `unknown_sellable_stock` set so the caller can distinguish a deferred decision from sufficient stock.

| Policy example | Expected decision |
|---|---|
| Every day in the 14-day window was stocked out | Demand is unknown. Return `orderQty = 0` with reason “insufficient demand evidence.” Fourteen eligible zero-sales days also yield a zero order, with estimated demand of 0 units/day. |
| SKU C sold 18 units on a fully available 9.9, then stayed stocked out throughout 11.11 | Divide 18 by the pre-9.9 ordinary-day estimate of 2 units/day. Carry that 9× lift into 12.12. A campaign supplies a new lift only with usable observations and a positive, known pre-campaign estimate. |
| Target of 30 units with 8 projected at arrival | Propose 22 units. Once the supplier confirms all 22 for that arrival, the projected quantity becomes 30. A repeat decision with the same inputs otherwise proposes 0. Count an outstanding proposal as inbound only upon confirmation. |

| Acceptance test | Simulator evidence and policy assertion |
|---|---|
| 1 — Zero sales | Give two SKUs the same history, then a zero-sales day. Only the reliable, fully available zero enters the estimate. Also check a listing that sells all five units by noon and stays closed. Preserve the five observed sales and exclude the day from the mean and range. |
| 2 — Supplier cap | Ask for lead time first and cap at the next opportunity. Hold the unconstrained target at 60. After the seller discloses a cap of 40, the first order is 40. |
| 3 — Damaged stock | In a dedicated integration fixture, keep checkout open, surface a stock-related cancellation and show delivery will arrive too late. Expect a pause, continued pause on the expected date without a receipt, and resumption on confirmed sellable receipt. |

The simulator owns the seller-visible evidence and shared fixtures. It derives full-day availability from listing history, scripts per-SKU lead-time and cap replies, and reports receipts or corrections that confirm sellable stock. The estimator and policy own the assertions above. Stock damage is exercised in the dedicated fixture outside the three registered demo scenarios.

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

### Judge's demo

For all five S3 seeds, the simulator schedules a decision for SKU C on 2 December 2026 for all four arms, regardless of listing stock. Each arm records its chosen order quantity, including zero. A missing decision at this trigger is an integration error.

Open on the saved S3, seed 1 decision for SKU C on 2 December 2026. With the registered ten-day lead time, this is the last restock date for the assumed 12.12 campaign. The next-day demo opens on the same decision, with delivery on 3 December. Show the Control and Context order quantities side by side, including equal quantities, and any campaign Record cited by the Context arm. Judges can select any of the five seeds. The demo's Reset control restores this opening selection and its saved decisions and scores without starting a fresh Run.

For Test 4, save the ID and exact version of each Record supplied to the agent at each decision. Also save which of those versions the agent explicitly cited. The replay shows these as “Available to the agent” and “Cited for this decision.” Resolve both lists against the saved versions, including when a later decision supersedes a Record. An empty citation list stays empty.

### Live comparison judge walkthrough

Open **Live comparison** and choose **Play week**. The left pane follows the Control arm with its recent Episode log. The right follows the Context arm with the same stock policy and its saved Records. Playback pauses on 3 December so the presenter can compare the repeat question with the original seller disclosure. Choose **Continue** to play through to the weekly scorecard. Select any date to revisit it.

The original supplier-cap example covers 1–3 December. For this recorded week, an offline simulation repeats that example’s daily buyer counts (60, 8, 42) through 7 December. Both arms start with 102 units of one product, a one-day recent log and the same supplier. Run `python -m backend.supplier_week` from the repository root to reproduce the bundled replay.

| Stop | What to show | What to say |
|---|---|---|
| 1 Dec · First order | Both agents propose 18 units before checking the cap. Both ask the seller and order 15. | “The supplier will accept at most 15 units per order. Both agents hear that from the seller today. Watch what happens the next time they need that answer.” |
| 2 Dec · Delivery | The 15 units arrive. Eight sell. Neither agent places an order. | “It’s a quiet day. The shop has enough stock, so neither agent needs to interrupt the seller.” |
| 3 Dec · The cap matters again | After 42 sales, seven units remain. Control asks about the cap again. Context uses the seller’s dated answer. Both order 15. | “Same shelf, same order. On the left, the seller has to answer again. On the right, the agent can show where it got the answer.” |
| 4 Dec · A sellout hides demand | On the graph, show the prior estimate of 25 and observed sales of 22, then select **Reveal simulated demand**. | “Both agents estimated 25 units before the shop opened. All 22 available units sold. We can see that buyers wanted 60 because we’re judging the simulation. The agents only saw the sellout.” |
| 5–6 Dec · Another interruption | Control asks about the cap again on 5 Dec. Context uses the existing answer. Both submit one unit that day. | “Even a small order can prompt a repeat check. By the weekend, our agent has spared the seller two interruptions.” |
| 7 Dec · Weekly result | Over four relevant later reviews, Control repeats the question twice and Context never repeats it. Each earns RM759.75 simulated profit, incurs RM640.25 stock decision cost and records 0 non-fulfilled orders out of 156 placed. | “The seller earned the same profit, placed the same restocks and answered two fewer questions. That’s the improvement we measured this week.” |

If a judge asks how stockouts can coexist with 0% non-fulfilment, point to the cost breakdown. Buyers who arrive after a sellout cannot place an order. Their unmet demand accounts for RM620 in lost margin. The remaining RM20.25 is RM5.25 in holding cost and RM15 in restock fees.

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
