import { type SyntheticEvent, useCallback, useEffect, useState } from "react";

import { fetchCurrentUser, login, logout, register, sendChatMessage } from "./api-calls";
import "./App.css";
import { AuthView } from "./components/AuthView";
import { ChatView } from "./components/ChatView";
import { HomeView } from "./components/HomeView";
import { ProfileView } from "./components/ProfileView";
import { HealthProvider } from "./contexts/HealthContext";
import type { ChatMessage, User } from "./types";
import {
  clearTokens,
  getAccessToken,
  getChatMessageContent,
  getCurrentPath,
  getErrorMessage,
  getLoginFormValues,
  getRefreshToken,
  getRegisterFormValues,
  saveTokens,
} from "./utils";

const initialChatMessages: ChatMessage[] = [
  {
    role: "assistant",
    content: "Hi, I am your travel assistant. Tell me where you want to go, when, and what kind of trip you like.",
  },
];

function App() {
  const [path, setPath] = useState(getCurrentPath);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(initialChatMessages);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatLoading, setChatLoading] = useState(false);

  function navigate(nextPath: string) {
    window.history.pushState({}, "", nextPath);
    setPath(getCurrentPath());
    setAuthMessage(null);
  }

  const loadCurrentUser = useCallback(async () => {
    const accessToken = getAccessToken();
    if (!accessToken) {
      setCurrentUser(null);
      return;
    }

    try {
      const user = await fetchCurrentUser(accessToken);
      setCurrentUser(user);
      setAuthMessage(null);
    } catch {
      clearTokens();
      setCurrentUser(null);
    }
  }, []);

  useEffect(() => {
    const onPopState = () => setPath(getCurrentPath());
    window.addEventListener("popstate", onPopState);

    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    void loadCurrentUser();
  }, [loadCurrentUser]);

  async function handleLogin(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage(null);

    const { email, password } = getLoginFormValues(event.currentTarget);

    try {
      const tokens = await login(email, password);
      saveTokens(tokens);
      await loadCurrentUser();
      navigate("/");
    } catch (error: unknown) {
      setAuthMessage(getErrorMessage(error, "Login failed"));
    }
  }

  async function handleRegister(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage(null);

    const { email, password, repeatPassword, fullName, inviteCode } = getRegisterFormValues(event.currentTarget);

    if (password !== repeatPassword) {
      setAuthMessage("Passwords do not match");
      return;
    }

    try {
      await register({ email, password, fullName, inviteCode });
      const tokens = await login(email, password);
      saveTokens(tokens);
      await loadCurrentUser();
      navigate("/");
    } catch (error: unknown) {
      setAuthMessage(getErrorMessage(error, "Registration failed"));
    }
  }

  function handleLogout() {
    const refreshToken = getRefreshToken();
    clearTokens();
    setCurrentUser(null);
    setAuthMessage(null);

    if (refreshToken) {
      void logout(refreshToken).catch(() => undefined);
    }

    navigate("/");
  }

  async function handleSendChatMessage(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    const accessToken = getAccessToken();
    const content = getChatMessageContent(event.currentTarget);
    if (!content || !accessToken || chatLoading) {
      return;
    }

    event.currentTarget.reset();
    setChatError(null);
    setChatLoading(true);

    const nextMessages: ChatMessage[] = [...chatMessages, { role: "user", content }];
    setChatMessages(nextMessages);

    try {
      const message = await sendChatMessage(accessToken, nextMessages);
      setChatMessages((messages) => [...messages, message]);
    } catch (error: unknown) {
      setChatError(getErrorMessage(error, "Travel assistant is unavailable"));
    } finally {
      setChatLoading(false);
    }
  }

  return (
    <HealthProvider>
      <main className="page">
        <section className="panel">
          <div className="topNav">
            {path === "/" ? (
              <span />
            ) : (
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
    </HealthProvider>
  );
}

export default App;
