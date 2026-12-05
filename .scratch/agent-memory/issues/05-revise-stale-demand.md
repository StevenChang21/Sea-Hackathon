# 05. Revise a stale demand pattern before tonight’s order

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Use contradictory ordinary-day observations to reassess a demand pattern in time for the current restock decision.

**Blocked by:** 04 — Use ordinary-day demand evidence in a restock review.

**Status:** Implemented and verified on `codex/daily-stock-memory` at `a0f11d7`. GitHub publication is pending approval.

## Acceptance criteria

- [x] For an expected range of 4–7, flag a sellout at 10. Treat a sellout at 5 as inconclusive.
- [x] A second distinct, comparable day in the same direction (12 sold with stock remaining) triggers reassessment before calculating tonight’s restock.
- [x] Trace the estimate used even if it stays the same. Preserve dated evidence and prior versions when superseding an inference.
