import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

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
  </main>;
}

createRoot(document.getElementById("root")).render(<App />);
