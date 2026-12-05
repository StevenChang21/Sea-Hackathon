# SEA Hackathon

## Reproduce the four-arm comparison

Activate the Python environment and install the backend and locked frontend dependencies once using the setup below. From the repository root, run:

```sh
python -m backend.reproduce
```

This recalculates the saved scores, builds the React screen, and opens the scoreboard and S3 decision replay together on a free local port. No API key is needed. Use `--json` for the same report without the browser or frontend build, or `--no-browser --port 8014` for a fixed local URL. On Windows activate the virtual environment with `.venv\Scripts\Activate.ps1`.

The included [saved fixture](backend/fixtures/comparison.json.gz) contains **60 synthetic run traces** for the three registered scenarios, four arms and five seeds. The scenario definitions are from commit `3a0b2796ea2cb429a67275cdb2f2dfc747c511f3`. The fixture tests the evaluation software. Its costs and orders are examples, not measured policy performance.

The S3 fixture gives RM500 control, RM440 context and RM400 oracle across four eligible seeds: 60% gap closed. The remaining seed breaches the limit. S1 exercises a zero denominator. S5 exercises a negative result and a missing date. Select a scenario and seed to inspect costs and eligibility. Reset returns to S3, seed 1 and the 2 December decision. All views use the same in-memory report.

### Saved runs and fresh runs

Pass a team's captured suite with `python -m backend.reproduce --bundle my-runs.json.gz`. A suite contains `source` (`fixture` or `saved-run`), `scenario_revision`, and `runs`. Each run extends the [single-run input](backend/fixtures/test-6.json) with a shared `world_id` for the underlying scenario/seed demand and a chronological `decisions` list. Include an explicit zero order when an arm decides to hold. The scorer derives the replay from these entries.

For control and context, capture the visible inputs actually passed to the decision at the time: listing stock, observed units sold, pause state, an ordered suffix of that arm's earlier entries, and available record versions. Store explicitly cited references on the decision. The collector's [fixture producer](backend/collect_runs.py) illustrates the exact wire format. The reader checks matched world IDs and decision points, the allowed model-input fields and the arm's prior history. The producer owns the isolation of its actual model calls and must log the actual inputs. Supply a world ID derived from the simulated world before policy actions change observations.

To collect **fresh runs**, supply the simulator owner's Python callable through the separate collector. It receives the registered scenario configuration, seed and arm, and returns one captured run. The team model runner and any credentials it requires are separate prerequisites for this command:

```sh
python -m backend.collect_runs --runner your_module:run_arm --output my-runs.json.gz
```

To exercise the same collector now with synthetic outcomes, use `python -m backend.collect_runs --fixture --output scratch-fixture.json.gz`. Always choose a new output filename. Both compressed and plain JSON are supported.

## Local development

The development stack was tested with Python 3.14 and Node.js 26. From the repository root, install the dependencies once.

```sh
python3.14 -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
npm --prefix frontend ci
```

Start FastAPI in one terminal.

```sh
.venv/bin/uvicorn backend.main:app --reload --reload-dir backend
```

Start Vite in a second terminal.

```sh
npm --prefix frontend run dev -- --host 127.0.0.1
```

Open [the local frontend](http://127.0.0.1:5173). It displays “API connected” when Vite can reach FastAPI on port 8000. The [API docs](http://127.0.0.1:8000/docs) include the health endpoint.

The status check runs without credentials. For future OpenAI calls, set `OPENAI_API_KEY` in the backend process environment.

Build the frontend with `npm --prefix frontend run build`.

## Run a closing stock review

From the repository root, run `python -m backend.stock_review` for a two-day,
one-SKU fixture. Each line shows the morning receipt, sales, closing stock,
holding cost in RM, policy decision, supplier outcome and fee in RM.

On 2 December, buyers purchase 6 units, leaving 4 units that cost RM0.20 to hold.
The listing stays open and the supplier accepts the authorized 2-unit order for
a fixed RM3 fee. Those 2 units arrive before buyers purchase 6 units the next day.
At that close, the proposed 6-unit order exceeds the seller's 2-unit permission.
Its submission and acceptance fields are null, and the fee is zero.

## Score a single saved run

With FastAPI and Vite running, open [Single-run evaluation](http://127.0.0.1:5173/evaluation).
The screen opens an eight-day Test 6 fixture. Use **Open saved run** to score a
local JSON file, or **Load example** to restore the fixture. Both the example and
uploads use the same scorer without a model or API key.

The [example input](backend/fixtures/test-6.json) is the simulator handoff.
Provide the scenario ID, arm, seed, and one shop-wide outcome per calendar date.
The three registered scenario IDs use their full configured horizon. The reserved
`test-6` fixture uses eight days and the S1 cost and marketplace rules.

| Daily field | Unit |
| --- | --- |
| `total_orders`, `non_fulfilled_orders` | Counts of distinct customer orders, including each multi-unit order once |
| `restock_orders` | Number of supplier orders placed that day |
| `closing_stock_units` | Units held across SKUs at daily close, for the holding cost |
| `lost_units_by_sku` | Lost units by SKU ID, valued at each SKU's configured margin |
| `listing_downtime_minutes` | Sum of unavailable listing minutes across SKUs |

For the example, the expected cost is RM20 for one restock + RM2 for 40 unit-days
+ RM40 lost margin = **RM62**, with two SKU-hours of downtime. On 7 June the
rolling count is 1/10, a breach worth one point. On 8 June it is 0/10. The run
retains its breach. Missing dates or order counts make the run incomplete.

Run the API acceptance tests from the repository root in the backend environment:

```sh
python -m unittest discover -s backend/tests -v
```

## Replay the S3 reorder decision

Open [Campaign decision replay](http://127.0.0.1:5173/evaluation/replay) with the same two development servers. It opens on seed 1, SKU C, 2 December 2026. Switch seeds to inspect a tie or a zero order. Reset returns to the opening decision from the already-loaded data. The included five-seed sample is illustrative.

For the agent handoff, point the backend environment variable `S3_REPLAY_FILE` at a saved JSON file matching the [sample decision slice](backend/fixtures/campaign-replay.json). Use `source: "saved-run"` for actual captured runs. Supply the scenario ID, date, SKU and a decision for each registered arm and seed. Each decision carries:

- `orderQty`, including an explicit zero.
- `available_records`, the ID, version and claim of each record **as supplied at decision time**.
- `cited_records`, the ID and version of each record explicitly cited in that decision. Supply an empty list for no citations.

The browser reads the bundle from `GET /api/evaluation/replay`. Missing decisions appear as integration errors for the affected seed. A citation must match a supplied version in the same decision. The replay needs no model credentials.
