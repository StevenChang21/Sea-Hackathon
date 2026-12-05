from fastapi import FastAPI, HTTPException

from .scoring import EXAMPLE, SavedRun, score_run
from .replay import router as replay_router
from .comparison import SAMPLE as COMPARISON_SAMPLE, compare, read_suite

app = FastAPI()
app.include_router(replay_router)


@app.get("/api/evaluation/comparison")
def example_comparison():
    return compare(read_suite(COMPARISON_SAMPLE))


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/evaluation/example")
def example_score():
    return score_run(SavedRun.model_validate_json(EXAMPLE.read_bytes()))


@app.post("/api/evaluation/score")
def score(run: SavedRun):
    try:
        return score_run(run)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
