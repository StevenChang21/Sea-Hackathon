import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
import RunScore from "./RunScore.jsx";
import CampaignReplay from "./CampaignReplay.jsx";
import Comparison from "./Comparison.jsx";

function App() {
  const [status, setStatus] = useState("Checking API connection…");
  useEffect(() => {
    async function checkHealth() {
      try {
        const response = await fetch("/api/health");
        const data = await response.json();
        setStatus(response.ok && data.status === "ok" ? "API connected" : "API unavailable");
      } catch {
        setStatus("API unavailable");
      }
    }
    checkHealth();
  }, []);

  return <main className="mx-auto max-w-xl px-6 py-16">
    <h1 className="text-3xl font-semibold">SEA Hackathon</h1>
    <p role="status" className="mt-3 text-slate-600">{status}</p>
    <a className="mt-6 block underline" href="/comparison">Compare all four arms</a>
    <a className="mt-6 inline-block underline" href="/evaluation">Open single-run evaluation</a>
    <a className="mt-3 block underline" href="/evaluation/replay">Open campaign decision replay</a>
  </main>;
}

const pages = { "/comparison": Comparison, "/evaluation": RunScore, "/evaluation/replay": CampaignReplay };
const Page = pages[window.location.pathname.replace(/\/$/, "")] ?? App;
createRoot(document.getElementById("root")).render(<Page />);
