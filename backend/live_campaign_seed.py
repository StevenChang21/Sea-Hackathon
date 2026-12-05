"""Run S3 seed 1 on GPT-5 mini with a shared US$10 ceiling and resumable responses."""

import argparse
import getpass
import gzip
import hashlib
import json
import os
import sqlite3
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from threading import Event

from openai import OpenAI

from .comparison import CAMPAIGN, REVISION, ROOT, Suite, compare
from .next_day_baselines import simulate_seed
from .openai_review import OpenAIReviewModel, parse_proposal
from .review_model import propose_review

MODEL = "gpt-5-mini-2025-08-07"
CAP = 10_000_000_000  # nano-USD
MAX_OUTPUT = 2048
# Reserve the entire context window at uncached input price, plus bounded output.
RESERVATION = 400_000 * 250 + MAX_OUTPUT * 2000
LEDGER = ROOT / "runs/local/S3-seed-1-gpt-5-mini.sqlite3"
BUNDLE = ROOT / "runs/S3-seed-1-gpt-5-mini-buyer-orders.json.gz"


def reserve(db, digest, context):
    with db:
        db.execute("BEGIN IMMEDIATE")
        used = db.execute("SELECT coalesce(sum(cost),0) FROM calls").fetchone()[0]
        if used + RESERVATION > CAP:
            raise RuntimeError("Insufficient room under the US$10 cap for another request.")
        return db.execute("INSERT INTO calls(hash,day,sku,phase,cost) VALUES(?,?,?,?,?)",
                          (digest, context["day"], context["sku"], context["phase"], RESERVATION)).lastrowid


def invoke(db, model, prompt, context):
    message = json.dumps([MODEL, MAX_OUTPUT, "minimal", prompt, context], sort_keys=True, allow_nan=False)
    digest = hashlib.sha256(message.encode()).hexdigest()
    row = db.execute("SELECT proposal FROM calls WHERE hash=? AND proposal IS NOT NULL", (digest,)).fetchone()
    if row:
        return json.loads(row[0])
    if model is None:
        raise RuntimeError("Combined replay encountered an input without a matching live response.")
    call_id = reserve(db, digest, context)
    response = model.request(prompt, context, max_output_tokens=MAX_OUTPUT, reasoning_effort="minimal",
                             service_tier="default")
    usage = response.usage
    if usage is None:
        raise RuntimeError("The API returned no metering. The reservation is retained.")
    cached = usage.input_tokens_details.cached_tokens if usage.input_tokens_details else 0
    cost = (usage.input_tokens - cached) * 250 + cached * 25 + usage.output_tokens * 2000
    with db:
        db.execute("UPDATE calls SET response_id=?,input=?,cached=?,output=?,cost=? WHERE id=?",
                   (response.id, usage.input_tokens, cached, usage.output_tokens, cost, call_id))
    try:
        proposal = parse_proposal(response)
    except ValueError as exc:
        raise RuntimeError(f"Invalid live response {response.id}; usage recorded.") from exc
    with db:
        db.execute("UPDATE calls SET proposal=? WHERE id=?", (json.dumps(proposal), call_id))
    return proposal


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--replay-only", action="store_true", help="Use the existing response ledger without API calls")
    args = parser.parse_args()
    if args.replay_only:
        save_replay(BUNDLE)
        return
    if BUNDLE.exists():
        raise SystemExit(f"Existing capture: {BUNDLE}")
    LEDGER.parent.mkdir(exist_ok=True)
    with closing(sqlite3.connect(LEDGER)) as db:
        db.execute("CREATE TABLE IF NOT EXISTS calls(id INTEGER PRIMARY KEY, hash TEXT, day TEXT, sku TEXT,"
                   "phase TEXT, cost INTEGER, response_id TEXT, input INTEGER, cached INTEGER, output INTEGER,"
                   "proposal TEXT)")
        db.execute("CREATE INDEX IF NOT EXISTS request_hash ON calls(hash)")
        db.commit()
    stop = Event()
    key = os.getenv("OPENAI_API_KEY") or getpass.getpass("Temporary project key: ")
    with OpenAI(api_key=key, base_url="https://api.openai.com/v1", max_retries=0, timeout=90) as client:
        model = OpenAIReviewModel(MODEL, client=client)

        def stream(arm, sku):
            # Each SKU has separate episodes and Records. Only exact live-input matches
            # can be reused in the final joint simulation, including all supplier replies.
            run_id = hashlib.sha256(f"{CAMPAIGN}/1/{arm}/next-day".encode()).hexdigest()
            try:
                with closing(sqlite3.connect(LEDGER, timeout=30)) as db:
                    def select(prompt, context):
                        if stop.is_set():
                            raise RuntimeError("Another stream stopped.")
                        if (context["run_id"], context["sku"]) == (run_id, sku):
                            return invoke(db, model, prompt, context)
                        return propose_review(prompt, context)
                    simulate_seed(CAMPAIGN, 1, review_model=select, model_name=MODEL)
                print(f"Completed live reviews for {arm}/{sku}", flush=True)
            except Exception:
                stop.set()
                raise

        with ThreadPoolExecutor(max_workers=6) as pool:
            jobs = [pool.submit(stream, arm, sku) for arm in ("control", "context") for sku in "ABC"]
            errors = []
            for job in jobs:
                try:
                    job.result()
                except Exception as exc:
                    errors.append(exc)
            if errors:
                error = next((e for e in errors if str(e) != "Another stream stopped."), errors[0])
                # Authentication errors can contain a portion of the supplied key.
                raise SystemExit(f"Live run stopped: {type(error).__name__} "
                                 f"(HTTP {getattr(error, 'status_code', None)}, "
                                 f"code {getattr(error, 'code', None)}). "
                                 + (str(error) if isinstance(error, RuntimeError) else "Consult the local ledger."))
    save_replay(BUNDLE)


def save_replay(output):
    if output.exists():
        raise SystemExit(f"Existing capture: {output}")
    with closing(sqlite3.connect(LEDGER.resolve().as_uri() + "?mode=ro", uri=True)) as db:
        runs = simulate_seed(CAMPAIGN, 1, review_model=lambda p, c: invoke(db, None, p, c),
                             model_name=f"OpenAI Responses {MODEL}")
    suite = Suite(source="saved-run", scenario_revision=REVISION, delivery_timing="next-day", runs=runs)
    result = compare(suite)
    row = next(s for s in result["scenarios"] if s["id"] == CAMPAIGN)["seeds"][0]
    if len(runs) != 4 or any(score["issues"] or score["status"] == "Incomplete" for score in row["arms"].values()):
        raise RuntimeError("Incomplete order or decision capture")
    with output.open("xb") as stream:
        stream.write(gzip.compress(suite.model_dump_json().encode(), mtime=0))
    print(f"Saved verified comparison to runs/{output.name}", flush=True)


if __name__ == "__main__":
    main()
