# 02. Learn a supplier MOQ and reuse it

**Parent:** [Agent memory spec #7](https://github.com/StevenChang21/Sea-Hackathon/issues/7)

**What to build:** Use a supplier response to make a valid later purchase after the original reply leaves the recent Episode log.

**Blocked by:** 01 — Complete one authorized stock review.

**Status:** Implemented and verified on `codex/daily-stock-memory` at `6640bf5`. GitHub publication is pending approval.

## Acceptance criteria

- [x] Give both arms the same model, prompt, tools and recent-history allowance. Return structured responses to their own submissions; a bare rejection discloses no MOQ.
- [x] Reject 8 units with an explicit MOQ of 12. Before cutoff allow one authorized revised submission. Show both buying 12 and skipping under different economics; do not retry after cutoff.
- [x] Save the dated rule in local SQLite for the context arm. Retrieve by Run, supplier, SKU and validity date. Demonstrate a valid first submission at a later review outside recent history and empty learned Records in a new Run.
