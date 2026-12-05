# 06. Replay a decision and compare matched Run outcomes

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Show whether a particular Record changed a decision and supply matched Run traces to the evaluation owner.

**Blocked by:** 04 — Use ordinary-day demand evidence in a restock review.

**Status:** Implemented and verified on `codex/daily-stock-memory` at `02c9b3d`. GitHub publication is pending approval.

## Acceptance criteria

- [x] Replay the same review with and without one demand Record, fixing all other inputs and starting state. Distinguish Record versions supplied from versions explicitly cited.
- [x] Show estimates and orders side by side, including an example where the MOQ leaves both orders at 12.
- [x] Export matched full-Run evidence for simulated profit in RM, stock decision cost, seven-day non-fulfilment and repeated seller questions. Preserve ties and breaches. Coordinate with GitHub issues #2 and #3 for scoring and the campaign replay.
