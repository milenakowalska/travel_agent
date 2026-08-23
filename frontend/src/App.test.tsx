import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";

const userResponse = {
  id: 1,
  email: "user@example.com",
  full_name: "Test User",
  is_active: true,
  created_at: "2026-08-23T08:00:00Z",
  updated_at: "2026-08-23T08:00:00Z",
};

const tokenResponse = {
  access_token: "access-token",
  refresh_token: "refresh-token",
  token_type: "bearer",
};

function mockFetch() {
  return vi.fn((url: string, init?: RequestInit) => {
    if (url.endsWith("/db-health")) {
      return Promise.resolve(response({ status: "ok" }));
    }

    if (url.endsWith("/health")) {
      return Promise.resolve(response({ status: "ok", service: "backend" }));
    }

    if (url.endsWith("/auth/register")) {
      const body = JSON.parse(String(init?.body ?? "{}")) as { invite_code?: string };
      if (body.invite_code === "bad-code") {
        return Promise.resolve(response({ detail: "Invalid invite code" }, 403));
      }

      return Promise.resolve(response(userResponse, 201));
    }

    if (url.endsWith("/auth/login")) {
      return Promise.resolve(response(tokenResponse));
    }

    if (url.endsWith("/auth/me")) {
      const headers = init?.headers as Record<string, string> | undefined;
      if (headers?.Authorization === "Bearer access-token") {
        return Promise.resolve(response(userResponse));
      }

      return Promise.resolve(response({ detail: "Invalid or expired token" }, 401));
    }

    if (url.endsWith("/auth/logout")) {
      return Promise.resolve(response(null, 204));
    }

    if (url.endsWith("/chat")) {
      return Promise.resolve(
        response({
          message: {
            role: "assistant",
            content:
              "Portugal is a great option for a warm, budget-friendly spring trip.\n\n- Lisbon for food and viewpoints\n- Algarve for beaches\n\n1. Book flights early",
          },
        }),
      );
    }

    return Promise.reject(new Error(`Unhandled request: ${url}`));
  });
}

function response(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  };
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

describe("App", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/");
    vi.stubGlobal("localStorage", createStorageMock());
    localStorage.clear();
    vi.stubGlobal("fetch", mockFetch());
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it("shows backend and database health when the API responds", async () => {
    render(<App />);

    expect(screen.getByRole("heading", { name: "Your AI travel planning MVP" })).toBeTruthy();
    expect(screen.getByText("Protected travel chatbot")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Create account" })).toBeTruthy();

    await waitFor(() => {
      expect(screen.getByText("backend: ok")).toBeTruthy();
      expect(screen.getByText("database: ok")).toBeTruthy();
    });
    expect(screen.queryByRole("button", { name: "Home" })).toBeNull();
  });

  it("logs in and shows the current user on the homepage", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Login" })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass1" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Login" }).at(-1)!);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });
    expect(screen.getByRole("button", { name: "Start planning" })).toBeTruthy();
    expect(localStorage.getItem("travel_agent_access_token")).toBe("access-token");
    expect(localStorage.getItem("travel_agent_refresh_token")).toBe("refresh-token");
  });

  it("registers, logs in, and shows the current user", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Register" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Register" })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Test User" },
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass1" },
    });
    fireEvent.change(screen.getByLabelText("Repeat password"), {
      target: { value: "StrongPass1" },
    });
    fireEvent.change(screen.getByLabelText("Invite code"), {
      target: { value: "portfolio-demo" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Register" }).at(-1)!);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/auth/register"),
      expect.objectContaining({
        body: expect.stringContaining('"invite_code":"portfolio-demo"'),
      }),
    );
  });

  it("logs out and clears stored tokens", async () => {
    localStorage.setItem("travel_agent_access_token", "access-token");
    localStorage.setItem("travel_agent_refresh_token", "refresh-token");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Logout" }));

    await waitFor(() => {
      expect(screen.getByText("You are not logged in")).toBeTruthy();
    });
    expect(localStorage.getItem("travel_agent_access_token")).toBeNull();
    expect(localStorage.getItem("travel_agent_refresh_token")).toBeNull();
  });

  it("shows and hides password fields", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Login" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Login" })).toBeTruthy();
    });

    const passwordInput = screen.getByLabelText("Password");
    expect(passwordInput.getAttribute("type")).toBe("password");

    fireEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(passwordInput.getAttribute("type")).toBe("text");

    fireEvent.click(screen.getByRole("button", { name: "Hide password" }));
    expect(passwordInput.getAttribute("type")).toBe("password");
  });

  it("does not register when repeated password does not match", async () => {
    const fetchMock = mockFetch();
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Register" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Register" })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass1" },
    });
    fireEvent.change(screen.getByLabelText("Repeat password"), {
      target: { value: "DifferentPass1" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Register" }).at(-1)!);

    expect(screen.getByText("Passwords do not match")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalledWith(
      expect.stringContaining("/auth/register"),
      expect.anything(),
    );
  });

  it("shows an invite code error when registration is forbidden", async () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Register" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Register" })).toBeTruthy();
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "user@example.com" },
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "StrongPass1" },
    });
    fireEvent.change(screen.getByLabelText("Repeat password"), {
      target: { value: "StrongPass1" },
    });
    fireEvent.change(screen.getByLabelText("Invite code"), {
      target: { value: "bad-code" },
    });
    fireEvent.click(screen.getAllByRole("button", { name: "Register" }).at(-1)!);

    await waitFor(() => {
      expect(screen.getByText("Invalid invite code")).toBeTruthy();
    });
  });

  it("shows profile info for a logged-in user", async () => {
    localStorage.setItem("travel_agent_access_token", "access-token");
    localStorage.setItem("travel_agent_refresh_token", "refresh-token");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Profile" }));

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Your account" })).toBeTruthy();
    });
    expect(screen.getByText("user@example.com")).toBeTruthy();
    expect(screen.getByText("Test User")).toBeTruthy();
    expect(screen.getByText("Active")).toBeTruthy();
  });

  it("protects the profile route when logged out", async () => {
    window.history.pushState({}, "", "/profile");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Login" })).toBeTruthy();
    });
    expect(screen.getByText("Please log in to view your profile")).toBeTruthy();
  });

  it("protects the chat route when logged out", async () => {
    window.history.pushState({}, "", "/chat");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Login" })).toBeTruthy();
    });
    expect(screen.getByText("Please log in to chat with the travel assistant")).toBeTruthy();
  });

  it("sends chat messages for a logged-in user", async () => {
    localStorage.setItem("travel_agent_access_token", "access-token");
    localStorage.setItem("travel_agent_refresh_token", "refresh-token");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Chat" })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Where should I go in March for sun?" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(screen.getByText("Where should I go in March for sun?")).toBeTruthy();
      expect(screen.getByText("Lisbon for food and viewpoints")).toBeTruthy();
      expect(screen.getByText("Algarve for beaches")).toBeTruthy();
      expect(screen.getByText("Book flights early")).toBeTruthy();
    });
  });

  it("sends chat messages when pressing enter", async () => {
    localStorage.setItem("travel_agent_access_token", "access-token");
    localStorage.setItem("travel_agent_refresh_token", "refresh-token");

    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });

    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Chat" })).toBeTruthy();
    });

    fireEvent.change(screen.getByLabelText("Message"), {
      target: { value: "Plan a weekend in Lisbon" },
    });
    fireEvent.keyDown(screen.getByLabelText("Message"), {
      key: "Enter",
      code: "Enter",
      charCode: 13,
    });

    await waitFor(() => {
      expect(screen.getByText("Plan a weekend in Lisbon")).toBeTruthy();
      expect(screen.getByText("Lisbon for food and viewpoints")).toBeTruthy();
    });
  });
});
