import { FormEvent, KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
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

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

const apiUrl = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");
const accessTokenKey = "travel_agent_access_token";
const refreshTokenKey = "travel_agent_refresh_token";

function getCurrentPath() {
  return ["/login", "/register", "/profile", "/chat"].includes(window.location.pathname)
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
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      role: "assistant",
      content: "Hi, I am your travel assistant. Tell me where you want to go, when, and what kind of trip you like.",
    },
  ]);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);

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
    const repeatPassword = String(formData.get("repeat_password") ?? "");
    const fullName = String(formData.get("full_name") ?? "");
    const inviteCode = String(formData.get("invite_code") ?? "");

    if (password !== repeatPassword) {
      setAuthMessage("Passwords do not match");
      return;
    }

    fetch(`${apiUrl}/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        password,
        full_name: fullName || null,
        invite_code: inviteCode || null,
      }),
    })
      .then((response) => {
        if (!response.ok) {
          if (response.status === 409) {
            throw new Error("Email is already registered");
          }

          if (response.status === 403) {
            throw new Error("Invalid invite code");
          }

          throw new Error("Registration failed");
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

  function handleSendChatMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const accessToken = localStorage.getItem(accessTokenKey);
    const formData = new FormData(event.currentTarget);
    const content = String(formData.get("message") ?? "").trim();
    if (!content || !accessToken || chatLoading) {
      return;
    }

    event.currentTarget.reset();
    setChatError(null);
    setChatLoading(true);

    const nextMessages: ChatMessage[] = [...chatMessages, { role: "user", content }];
    setChatMessages(nextMessages);

    fetch(`${apiUrl}/chat`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages: nextMessages }),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(response.status === 401 ? "Please log in again" : "Travel assistant is unavailable");
        }

        return response.json() as Promise<{ message: ChatMessage }>;
      })
      .then((data) => {
        setChatMessages((messages) => [...messages, data.message]);
      })
      .catch((error: unknown) => {
        setChatError(error instanceof Error ? error.message : "Travel assistant is unavailable");
      })
      .finally(() => {
        setChatLoading(false);
      });
  }

  return (
    <main className="page">
      <section className="panel">
        <div className="topNav">
          {path === "/" ? <span /> : (
            <button className="navButton" type="button" onClick={() => navigate("/")}>
              Home
            </button>
          )}
          {currentUser ? (
            <div className="navActions">
              <button className="navButton" type="button" onClick={() => navigate("/chat")}>
                Chat
              </button>
              <button className="navButton" type="button" onClick={() => navigate("/profile")}>
                Profile
              </button>
              <button className="navButton" type="button" onClick={handleLogout}>
                Logout
              </button>
            </div>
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
            onCreateAccount={() => navigate("/register")}
            onStartChat={() => navigate("/chat")}
          />
        ) : path === "/profile" ? (
          currentUser ? (
            <ProfileView currentUser={currentUser} />
          ) : (
            <AuthView
              title="Login"
              submitLabel="Login"
              message={authMessage ?? "Please log in to view your profile"}
              onSubmit={handleLogin}
              onSwitch={() => navigate("/register")}
              switchLabel="Create an account"
              showFullName={false}
            />
          )
        ) : path === "/chat" ? (
          currentUser ? (
            <ChatView
              messages={chatMessages}
              error={chatError}
              loading={chatLoading}
              onSubmit={handleSendChatMessage}
            />
          ) : (
            <AuthView
              title="Login"
              submitLabel="Login"
              message={authMessage ?? "Please log in to chat with the travel assistant"}
              onSubmit={handleLogin}
              onSwitch={() => navigate("/register")}
              switchLabel="Create an account"
              showFullName={false}
            />
          )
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
  onCreateAccount: () => void;
  onStartChat: () => void;
};

function HomeView({
  health,
  dbHealth,
  backendError,
  dbError,
  currentUser,
  onCreateAccount,
  onStartChat,
}: HomeViewProps) {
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

type ProfileViewProps = {
  currentUser: User;
};

function ProfileView({ currentUser }: ProfileViewProps) {
  return (
    <div className="profilePanel">
      <p className="eyebrow">Profile</p>
      <h1 className="authTitle">Your account</h1>
      <dl className="profileList">
        <div>
          <dt>Email</dt>
          <dd>{currentUser.email}</dd>
        </div>
        <div>
          <dt>Full name</dt>
          <dd>{currentUser.full_name || "Not set"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{currentUser.is_active ? "Active" : "Inactive"}</dd>
        </div>
        <div>
          <dt>Created</dt>
          <dd>{new Date(currentUser.created_at).toLocaleString()}</dd>
        </div>
      </dl>
    </div>
  );
}

type ChatViewProps = {
  messages: ChatMessage[];
  error: string | null;
  loading: boolean;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
};

function ChatView({ messages, error, loading, onSubmit }: ChatViewProps) {
  const messageListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!messageListRef.current) {
      return;
    }

    messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
  }, [messages, loading]);

  function handleMessageKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <div className="chatPanel">
      <p className="eyebrow">Travel Assistant</p>
      <h1 className="authTitle">Chat</h1>
      <div className="messageList" aria-live="polite" ref={messageListRef}>
        {messages.map((message, index) => (
          <div className={`messageBubble ${message.role}`} key={`${message.role}-${index}`}>
            {message.role === "assistant" ? (
              <FormattedMessage content={message.content} />
            ) : (
              <p>{message.content}</p>
            )}
          </div>
        ))}
        {loading ? (
          <div className="messageBubble assistant">
            <p>Thinking...</p>
          </div>
        ) : null}
      </div>

      <form className="chatForm" onSubmit={onSubmit}>
        <label className="field chatField">
          <span>Message</span>
          <textarea
            name="message"
            placeholder="Ask about destinations, timing, budgets, routes..."
            rows={3}
            onKeyDown={handleMessageKeyDown}
            required
          />
        </label>
        {error ? <p className="formMessage">{error}</p> : null}
        <button className="primaryButton formSubmit" disabled={loading} type="submit">
          Send
        </button>
      </form>
    </div>
  );
}

function FormattedMessage({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  let currentList: { type: "ul" | "ol"; items: ReactNode[] } | null = null;

  function flushList() {
    if (!currentList) {
      return;
    }

    const ListTag = currentList.type;
    blocks.push(
      <ListTag key={`list-${blocks.length}`}>
        {currentList.items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ListTag>,
    );
    currentList = null;
  }

  content.split(/\r?\n/).forEach((line) => {
    const trimmedLine = line.trim();
    if (!trimmedLine) {
      flushList();
      return;
    }

    const bulletMatch = trimmedLine.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (currentList?.type !== "ul") {
        flushList();
        currentList = { type: "ul", items: [] };
      }
      currentList.items.push(renderInlineFormatting(bulletMatch[1]));
      return;
    }

    const numberedMatch = trimmedLine.match(/^\d+[.)]\s+(.+)$/);
    if (numberedMatch) {
      if (currentList?.type !== "ol") {
        flushList();
        currentList = { type: "ol", items: [] };
      }
      currentList.items.push(renderInlineFormatting(numberedMatch[1]));
      return;
    }

    flushList();
    blocks.push(<p key={`paragraph-${blocks.length}`}>{renderInlineFormatting(trimmedLine)}</p>);
  });

  flushList();

  return <div className="messageContent">{blocks}</div>;
}

function renderInlineFormatting(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }

    return part;
  });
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
  const [showPassword, setShowPassword] = useState(false);
  const [showRepeatPassword, setShowRepeatPassword] = useState(false);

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
          <PasswordInput
            autoComplete={showFullName ? "new-password" : "current-password"}
            name="password"
            visible={showPassword}
            onToggle={() => setShowPassword((visible) => !visible)}
          />
        </label>

        {showFullName ? (
          <label className="field">
            <span>Repeat password</span>
            <PasswordInput
              autoComplete="new-password"
              name="repeat_password"
              visible={showRepeatPassword}
              onToggle={() => setShowRepeatPassword((visible) => !visible)}
            />
          </label>
        ) : null}

        {showFullName ? (
          <label className="field">
            <span>Invite code</span>
            <input name="invite_code" type="text" autoComplete="off" />
          </label>
        ) : null}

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

type PasswordInputProps = {
  autoComplete: string;
  name: string;
  visible: boolean;
  onToggle: () => void;
};

function PasswordInput({ autoComplete, name, visible, onToggle }: PasswordInputProps) {
  return (
    <div className="passwordInput">
      <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} required />
      <button
        aria-label={visible ? "Hide password" : "Show password"}
        className="iconButton"
        type="button"
        onClick={onToggle}
      >
        <EyeIcon hidden={visible} />
      </button>
    </div>
  );
}

function EyeIcon({ hidden }: { hidden: boolean }) {
  return (
    <svg aria-hidden="true" className="eyeIcon" viewBox="0 0 24 24">
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="3" />
      {hidden ? <path d="M4 20 20 4" /> : null}
    </svg>
  );
}

export default App;
