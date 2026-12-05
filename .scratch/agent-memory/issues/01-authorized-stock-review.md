# 01. Complete one authorized stock review

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Drive one SKU through a closing review with the simulator and policy contracts. Show what the seller should order, whether the listing should stay open, and what actually happened.

**Blocked by:** None (can start immediately).

**Status:** Implemented and verified on `codex/daily-stock-memory` at `4138ff5`. GitHub publication is pending approval.

## Acceptance criteria

- [x] Use a small fixture with one-day inbound delivery and a review after sales and closing-stock holding costs.
- [x] Show the policy's restock quantity and pause decision. Submit an authorized purchase immediately and leave an unauthorized purchase as a proposal.
- [x] Distinguish submission, supplier acceptance and next-day delivery. Only accepted units count as incoming and incur a fixed restock fee.

Run `python -m backend.stock_review` from the integration checkout to see the two-day fixture. All 32 stock-policy, simulator and backend tests passed.
