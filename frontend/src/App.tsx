import { useEffect, useState } from "react";
import "./App.css";
import logo from "./images/logo-256.png";

type HealthResponse = {
  status: string;
  service?: string;
};

const apiUrl = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

function App() {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [dbHealth, setDbHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${apiUrl}/health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Backend returned ${response.status}`);
        }

        return response.json() as Promise<HealthResponse>;
      })
      .then((data) => {
        setHealth(data);
        setBackendError(null);
      })
      .catch((caughtError: unknown) => {
        setHealth(null);
        setBackendError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      });
  }, []);

  useEffect(() => {
    fetch(`${apiUrl}/db-health`)
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Backend returned ${response.status}`);
        }

        return response.json() as Promise<HealthResponse>;
      })
      .then((data) => {
        setDbHealth(data);
        setDbError(null);
      })
      .catch((caughtError: unknown) => {
        setDbHealth(null);
        setDbError(caughtError instanceof Error ? caughtError.message : "Unknown error");
      });
  }, []);

  return (
    <main className="page">
      <section className="panel">
        <div className="logoFrame">
          <img src={logo} alt="Travel Agent logo" className="logo" />
        </div>
        <p className="eyebrow">Travel Agent</p>
        <h1>Coming soon...</h1>
        <p className="intro">
          An AI-powered agentic app to help you plan your next trip!
        </p>

        <div className="statusList">
          <div className="statusRow">
            <span className={`dot ${health ? "online" : "offline"}`} />
            <div>
              <p className="statusLabel">Backend health</p>
              <p className="statusValue">
                {health ? `${health.service ?? "backend"}: ${health.status}` : backendError ?? "Checking..."}
              </p>
            </div>
          </div>

          <div className="statusRow">
            <span className={`dot ${dbHealth ? "online" : "offline"}`} />
            <div>
              <p className="statusLabel">Database health</p>
              <p className="statusValue">
                {dbHealth ? `database: ${dbHealth.status}` : dbError ?? "Checking..."}
              </p>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
