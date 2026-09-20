import { type SyntheticEvent, useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";

import { fetchCurrentUser, login, logout, register } from "../lib/api-calls";
import type { User } from "../lib/types";
import {
  clearTokens,
  getAccessToken,
  getErrorMessage,
  getLoginFormValues,
  getRefreshToken,
  getRegisterFormValues,
  saveTokens,
} from "../lib/utils";

export function useAuth() {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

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
    void loadCurrentUser();
  }, [loadCurrentUser]);

  useEffect(() => {
    setAuthMessage(null);
  }, [location.pathname]);

  async function handleLogin(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthMessage(null);
    const { email, password } = getLoginFormValues(event.currentTarget);

    try {
      saveTokens(await login(email, password));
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
      saveTokens(await login(email, password));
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

  return { currentUser, authMessage, handleLogin, handleRegister, handleLogout };
}
