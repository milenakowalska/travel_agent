import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchCurrentUser,
  fetchDbHealth,
  fetchHealth,
  login,
  register,
  sendChatMessage,
} from "./api-calls";
import type { ChatMessage } from "./types";

function response(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  } as Response;
}

describe("api-calls", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads backend and database health", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(response({ status: "ok", service: "backend" }))
      .mockResolvedValueOnce(response({ status: "ok" }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(fetchHealth()).resolves.toEqual({ status: "ok", service: "backend" });
    await expect(fetchDbHealth()).resolves.toEqual({ status: "ok" });

    expect(fetchMock).toHaveBeenCalledWith("/api/health");
    expect(fetchMock).toHaveBeenCalledWith("/api/db-health");
  });

  it("sends bearer auth when loading the current user", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ id: 1, email: "user@example.com" }));
    vi.stubGlobal("fetch", fetchMock);

    await fetchCurrentUser("access-token");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/me",
      expect.objectContaining({
        headers: {
          Authorization: "Bearer access-token",
        },
      }),
    );
  });

  it("submits login as urlencoded form data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      response({
        access_token: "access",
        refresh_token: "refresh",
        token_type: "bearer",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await login("user@example.com", "secret");

    const init = fetchMock.mock.calls[0][1] as RequestInit;
    expect(fetchMock.mock.calls[0][0]).toBe("/api/auth/login");
    expect(init.method).toBe("POST");
    expect(init.headers).toEqual({ "Content-Type": "application/x-www-form-urlencoded" });
    expect(String(init.body)).toBe("username=user%40example.com&password=secret");
  });

  it("maps registration conflicts and forbidden invite codes to friendly errors", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({ detail: "exists" }, 409)));
    await expect(
      register({
        email: "user@example.com",
        password: "secret",
        fullName: "",
        inviteCode: "",
      }),
    ).rejects.toThrow("Email is already registered");

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(response({ detail: "forbidden" }, 403)));
    await expect(
      register({
        email: "user@example.com",
        password: "secret",
        fullName: "",
        inviteCode: "bad",
      }),
    ).rejects.toThrow("Invalid invite code");
  });

  it("returns the assistant message from chat responses", async () => {
    const assistantMessage: ChatMessage = {
      role: "assistant",
      content: "Try Lisbon.",
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response({ message: assistantMessage })));

    await expect(
      sendChatMessage("access-token", [
        {
          role: "user",
          content: "Where should I go?",
        },
      ]),
    ).resolves.toEqual(assistantMessage);
  });
});
