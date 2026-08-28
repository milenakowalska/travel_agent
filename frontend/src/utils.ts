import { createElement, type ReactNode } from "react";

import type { TokenResponse } from "./types";

export const accessTokenKey = "travel_agent_access_token";
export const refreshTokenKey = "travel_agent_refresh_token";

export function getCurrentPath() {
  return ["/login", "/register", "/profile", "/chat"].includes(window.location.pathname)
    ? window.location.pathname
    : "/";
}

export function getAccessToken() {
  return localStorage.getItem(accessTokenKey);
}

export function getRefreshToken() {
  return localStorage.getItem(refreshTokenKey);
}

export function saveTokens(tokens: TokenResponse) {
  localStorage.setItem(accessTokenKey, tokens.access_token);
  localStorage.setItem(refreshTokenKey, tokens.refresh_token);
}

export function clearTokens() {
  localStorage.removeItem(accessTokenKey);
  localStorage.removeItem(refreshTokenKey);
}

export function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function getLoginFormValues(form: HTMLFormElement) {
  const formData = new FormData(form);

  return {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  };
}

export function getRegisterFormValues(form: HTMLFormElement) {
  const formData = new FormData(form);

  return {
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
    repeatPassword: String(formData.get("repeat_password") ?? ""),
    fullName: String(formData.get("full_name") ?? ""),
    inviteCode: String(formData.get("invite_code") ?? ""),
  };
}

export function getChatMessageContent(form: HTMLFormElement) {
  const formData = new FormData(form);

  return String(formData.get("message") ?? "").trim();
}

export function renderInlineFormatting(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return createElement("strong", { key: index }, part.slice(2, -2));
    }

    return part;
  });
}
