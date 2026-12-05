# 04. Use ordinary-day demand evidence in a restock review

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Retrieve dated observations that can inform a specific restock. Pass the evidence to the estimator and expose the resulting estimate and order.

**Blocked by:** 02 — Learn a supplier MOQ and reuse it.

**Status:** Implemented and verified on `codex/daily-stock-memory` at `37d9aa6`. GitHub publication is pending approval.

## Acceptance criteria

- [x] Exercise fully available days with 4, 5 and 6 sales, a sellout that provides a lower bound, and an all-day stockout with unknown demand.
- [x] Count each SKU-day once across recent history and retrieved Records. Write a demand Record only when it has a decision impact.
- [x] Reject cross-SKU, cross-Run and future-dated citations. Log the reason, preserve existing Record status and complete the review using verified inputs.
