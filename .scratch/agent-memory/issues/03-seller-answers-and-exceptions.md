# 03. Apply seller answers, exceptions, and changed supplier rules

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Use a seller answer for the purchase and time period it covers; preserve the previous version when a standing rule changes.

**Blocked by:** 02 — Learn a supplier MOQ and reuse it.

**Status:** Implemented and verified on `codex/daily-stock-memory` at `0a96b67`. GitHub publication is pending approval.

## Acceptance criteria

- [x] Ask at most one seller question when the answer could change the decision. A zero restock needs no supplier-cap question.
- [x] With a disclosed cap of 15 and permission to execute, proposed quantities of 10 and 18 produce orders of 10 and 15.
- [x] Distinguish one-purchase approval, a one-day exception and a lasting change. Acceptance below a saved MOQ flags uncertainty; clarify when it next matters.
