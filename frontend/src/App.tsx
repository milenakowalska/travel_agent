import { FormEvent, useEffect, useState } from "react";
import "./App.css";
import logo from "./images/logo-256.png";

type HealthResponse = {
  status: string;
  service?: string;
};

type User = {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

const apiUrl = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
const accessTokenKey = "travel_agent_access_token";
const refreshTokenKey = "travel_agent_refresh_token";

function getCurrentPath() {
  return window.location.pathname === "/login" || window.location.pathname === "/register"
    ? window.location.pathname
    : "/";
}

function App() {
  const [path, setPath] = useState(getCurrentPath);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [dbHealth, setDbHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  function navigate(nextPath: string) {
    window.history.pushState({}, "", nextPath);
    setPath(getCurrentPath());
    setAuthMessage(null);
  }

  function saveTokens(tokens: TokenResponse) {
    localStorage.setItem(accessTokenKey, tokens.access_token);
    localStorage.setItem(refreshTokenKey, tokens.refresh_token);
  }

  function clearTokens() {
    localStorage.removeItem(accessTokenKey);
    localStorage.removeItem(refreshTokenKey);
  }

  function loadCurrentUser() {
    const accessToken = localStorage.getItem(accessTokenKey);
    if (!accessToken) {
      setCurrentUser(null);
      return;
    }

    fetch(`${apiUrl}/auth/me`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Session expired");
        }

        return response.json() as Promise<User>;
      })
      .then((user) => {
        setCurrentUser(user);
        setAuthMessage(null);
      })
      .catch(() => {
        clearTokens();
        setCurrentUser(null);
      });
  }

  useEffect(() => {
    const onPopState = () => setPath(getCurrentPath());
    window.addEventListener("popstate", onPopState);

    return () => window.removeEventListener("popstate", onPopState);
  }, []);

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

  useEffect(() => {
    loadCurrentUser();
  }, []);

  function login(email: string, password: string) {
    const formData = new URLSearchParams();
    formData.set("username", email);
    formData.set("password", password);

    return fetch(`${apiUrl}/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData,
    }).then((response) => {
      if (!response.ok) {
        throw new Error("Invalid email or password");
      }

      return response.json() as Promise<TokenResponse>;
    });
  }

  function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");

    login(email, password)
      .then((tokens) => {
        saveTokens(tokens);
        loadCurrentUser();
        navigate("/");
      })
      .catch((error: unknown) => {
        setAuthMessage(error instanceof Error ? error.message : "Login failed");
      });
  }

  function handleRegister(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage(null);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "");
    const password = String(formData.get("password") ?? "");
    const fullName = String(formData.get("full_name") ?? "");

    fetch(`${apiUrl}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        full_name: fullName || null,
      }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(response.status === 409 ? "Email is already registered" : "Registration failed");
        }

        return login(email, password);
      })
      .then((tokens) => {
        saveTokens(tokens);
        loadCurrentUser();
        navigate("/");
      })
      .catch((error: unknown) => {
        setAuthMessage(error instanceof Error ? error.message : "Registration failed");
      });
  }

  function handleLogout() {
    const refreshToken = localStorage.getItem(refreshTokenKey);
    clearTokens();
    setCurrentUser(null);
    setAuthMessage(null);

    if (refreshToken) {
      fetch(`${apiUrl}/auth/logout`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ refresh_token: refreshToken }),
      }).catch(() => undefined);
    }

    navigate("/");
  }

  return (
    <main className="page">
      <section className="panel">
        <div className="topNav">
          <button className="navButton" type="button" onClick={() => navigate("/")}>
            Home
          </button>
          {currentUser ? (
            <button className="navButton" type="button" onClick={handleLogout}>
              Logout
            </button>
          ) : (
            <div className="navActions">
              <button className="navButton" type="button" onClick={() => navigate("/login")}>
                Login
              </button>
              <button className="primaryButton" type="button" onClick={() => navigate("/register")}>
                Register
              </button>
            </div>
          )}
        </div>

        {path === "/" ? (
          <HomeView
            health={health}
            dbHealth={dbHealth}
            backendError={backendError}
            dbError={dbError}
            currentUser={currentUser}
          />
        ) : path === "/login" ? (
          <AuthView
            title="Login"
            submitLabel="Login"
            message={authMessage}
            onSubmit={handleLogin}
            onSwitch={() => navigate("/register")}
            switchLabel="Create an account"
            showFullName={false}
          />
        ) : (
          <AuthView
            title="Register"
            submitLabel="Register"
            message={authMessage}
            onSubmit={handleRegister}
            onSwitch={() => navigate("/login")}
            switchLabel="Already have an account"
            showFullName
          />
        )}
      </section>
    </main>
  );
}

type HomeViewProps = {
  health: HealthResponse | null;
  dbHealth: HealthResponse | null;
  backendError: string | null;
  dbError: string | null;
  currentUser: User | null;
};

function HomeView({ health, dbHealth, backendError, dbError, currentUser }: HomeViewProps) {
  const displayName = currentUser?.full_name || currentUser?.email;

  return (
    <>
      <div className="logoFrame">
        <img src={logo} alt="Travel Agent logo" className="logo" />
      </div>
      <p className="eyebrow">Travel Agent</p>
      <h1>Coming soon...</h1>
      <p className="intro">An AI-powered agentic app to help you plan your next trip!</p>

      {currentUser ? (
        <p className="sessionText">Logged in as {displayName}</p>
      ) : (
        <p className="sessionText">You are not logged in</p>
      )}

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

type AuthViewProps = {
  title: string;
  submitLabel: string;
  message: string | null;
  showFullName: boolean;
  switchLabel: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onSwitch: () => void;
};

function AuthView({
  title,
  submitLabel,
  message,
  showFullName,
  switchLabel,
  onSubmit,
  onSwitch,
}: AuthViewProps) {
  return (
    <div className="authPanel">
      <p className="eyebrow">Travel Agent</p>
      <h1 className="authTitle">{title}</h1>
      <form className="authForm" onSubmit={onSubmit}>
        {showFullName ? (
          <label className="field">
            <span>Full name</span>
            <input name="full_name" type="text" autoComplete="name" />
          </label>
        ) : null}

        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>

        <label className="field">
          <span>Password</span>
          <input
            name="password"
            type="password"
            autoComplete={showFullName ? "new-password" : "current-password"}
            required
          />
        </label>

        {message ? <p className="formMessage">{message}</p> : null}

        <button className="primaryButton formSubmit" type="submit">
          {submitLabel}
        </button>
      </form>

      <button className="navButton switchButton" type="button" onClick={onSwitch}>
        {switchLabel}
      </button>
    </div>
  );
}

export default App;
