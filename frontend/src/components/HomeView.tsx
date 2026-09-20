import { useHealth } from "../contexts/HealthContext";
import logo from "../images/logo-256.png";
import type { HomeViewProps } from "../lib/types";

export function HomeView({ currentUser, onCreateAccount, onStartChat }: HomeViewProps) {
  const { health, dbHealth, backendError, dbError } = useHealth();
  const displayName = currentUser?.full_name || currentUser?.email;

  return (
    <>
      <div className="logoFrame">
        <img src={logo} alt="Travel Agent logo" className="logo" />
      </div>
      <p className="eyebrow">Travel Agent</p>
      <h1>Your AI travel planner</h1>
      <p className="intro">
        Chat with a travel assistant, compare destination ideas, and shape your next trip with practical suggestions.
      </p>

      {currentUser ? (
        <p className="sessionText">Logged in as {displayName}</p>
      ) : (
        <p className="sessionText">You are not logged in</p>
      )}

      <div className="homeActions">
        {currentUser ? (
          <button className="primaryButton" type="button" onClick={onStartChat}>
            Start planning
          </button>
        ) : (
          <button className="primaryButton" type="button" onClick={onCreateAccount}>
            Create account
          </button>
        )}
      </div>

      <ul className="featureList" aria-label="Available features">
        <li>Secure registration and login</li>
        <li>Protected travel chatbot</li>
        <li>Session-based conversation context</li>
      </ul>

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
    </>
  );
}
