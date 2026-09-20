import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router";

import "./App.css";
import { AuthView } from "./components/AuthView";
import { ChatPage } from "./components/ChatPage";
import { HomeView } from "./components/HomeView";
import { ProfileView } from "./components/ProfileView";
import { HealthProvider } from "./contexts/HealthContext";
import { useAuth } from "./hooks/useAuth";

function AppRoutes() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { currentUser, authMessage, handleLogin, handleRegister, handleLogout } = useAuth();

  const loginView = (message: string | null = authMessage) => (
    <AuthView
      title="Login"
      submitLabel="Login"
      message={message}
      onSubmit={handleLogin}
      onSwitch={() => navigate("/register")}
      switchLabel="Create an account"
      showFullName={false}
    />
  );

  return (
    <HealthProvider>
      <main className="page">
        <section className="panel">
          <nav className="topNav" aria-label="Main navigation">
            {pathname === "/" ? <span /> : <Link className="navButton" to="/">Home</Link>}
            {currentUser ? (
              <div className="navActions">
                <Link className="navButton" to="/chat">Chat</Link>
                <Link className="navButton" to="/profile">Profile</Link>
                <button className="navButton" type="button" onClick={handleLogout}>Logout</button>
              </div>
            ) : (
              <div className="navActions">
                <Link className="navButton" to="/login">Login</Link>
                <Link className="primaryButton" to="/register">Register</Link>
              </div>
            )}
          </nav>

          <Routes>
            <Route path="/" element={
              <HomeView
                currentUser={currentUser}
                onCreateAccount={() => navigate("/register")}
                onStartChat={() => navigate("/chat")}
              />
            } />
            <Route path="/login" element={loginView()} />
            <Route path="/register" element={
              <AuthView
                title="Register"
                submitLabel="Register"
                message={authMessage}
                onSubmit={handleRegister}
                onSwitch={() => navigate("/login")}
                switchLabel="Already have an account"
                showFullName
              />
            } />
            <Route path="/profile" element={currentUser
              ? <ProfileView currentUser={currentUser} />
              : loginView(authMessage ?? "Please log in to view your profile")
            } />
            <Route path="/chat" element={currentUser
              ? <ChatPage />
              : loginView(authMessage ?? "Please log in to chat with the travel assistant")
            } />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </section>
      </main>
    </HealthProvider>
  );
}

export default function App() {
  return <BrowserRouter><AppRoutes /></BrowserRouter>;
}
