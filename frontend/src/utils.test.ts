import { isValidElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  accessTokenKey,
  clearTokens,
  getChatMessageContent,
  getCurrentPath,
  getErrorMessage,
  getLoginFormValues,
  getRegisterFormValues,
  refreshTokenKey,
  renderInlineFormatting,
  saveTokens,
} from "./utils";

function createForm(fields: Record<string, string>) {
  const form = document.createElement("form");

  Object.entries(fields).forEach(([name, value]) => {
    const input = document.createElement("input");
    input.name = name;
    input.value = value;
    form.append(input);
  });

  return form;
}

function createStorageMock() {
  const values = new Map<string, string>();

  return {
    clear: vi.fn(() => values.clear()),
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    removeItem: vi.fn((key: string) => values.delete(key)),
    setItem: vi.fn((key: string, value: string) => values.set(key, value)),
  };
}

describe("utils", () => {
  beforeEach(() => {
    vi.stubGlobal("localStorage", createStorageMock());
  });

  afterEach(() => {
    localStorage.clear();
    window.history.pushState({}, "", "/");
    vi.unstubAllGlobals();
  });

  it("normalizes unsupported routes to the homepage", () => {
    window.history.pushState({}, "", "/profile");
    expect(getCurrentPath()).toBe("/profile");

    window.history.pushState({}, "", "/unknown");
    expect(getCurrentPath()).toBe("/");
  });

  it("saves and clears auth tokens", () => {
    saveTokens({
      access_token: "access",
      refresh_token: "refresh",
      token_type: "bearer",
    });

    expect(localStorage.getItem(accessTokenKey)).toBe("access");
    expect(localStorage.getItem(refreshTokenKey)).toBe("refresh");

    clearTokens();

    expect(localStorage.getItem(accessTokenKey)).toBeNull();
    expect(localStorage.getItem(refreshTokenKey)).toBeNull();
  });

  it("extracts login, registration, and chat form values", () => {
    expect(
      getLoginFormValues(
        createForm({
          email: "user@example.com",
          password: "secret",
        }),
      ),
    ).toEqual({
      email: "user@example.com",
      password: "secret",
    });

    expect(
      getRegisterFormValues(
        createForm({
          email: "new@example.com",
          password: "first",
          repeat_password: "second",
          full_name: "New User",
          invite_code: "portfolio-demo",
        }),
      ),
    ).toEqual({
      email: "new@example.com",
      password: "first",
      repeatPassword: "second",
      fullName: "New User",
      inviteCode: "portfolio-demo",
    });

    expect(getChatMessageContent(createForm({ message: "  Plan Lisbon  " }))).toBe("Plan Lisbon");
  });

  it("formats only double-asterisk inline text as strong elements", () => {
    const parts = renderInlineFormatting("Visit **Lisbon** in spring");

    expect(parts[0]).toBe("Visit ");
    expect(isValidElement(parts[1])).toBe(true);
    expect(parts[2]).toBe(" in spring");
  });

  it("returns fallback messages for non-error values", () => {
    expect(getErrorMessage(new Error("Detailed failure"), "Fallback")).toBe("Detailed failure");
    expect(getErrorMessage("nope", "Fallback")).toBe("Fallback");
  });
});
