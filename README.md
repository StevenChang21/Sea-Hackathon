# SEA Hackathon

[Open the inventory simulator](https://kedai-stockroom-sea-lab.lovableopossum5.chatgpt.site) or read the [seller scenarios and policy integration guide](scenarios/SELLER-SIMULATOR.md).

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

Open [the local frontend](http://127.0.0.1:5173). The simulator runs in the browser. FastAPI is optional for the baseline demo. The [API docs](http://127.0.0.1:8000/docs) include the health endpoint.

The status check runs without credentials. For future OpenAI calls, set `OPENAI_API_KEY` in the backend process environment.

Build the frontend with `npm --prefix frontend run build`.
