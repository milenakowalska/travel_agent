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
    fireEvent.click(screen.getAllByRole("button", { name: "Register" }).at(-1)!);

    await waitFor(() => {
      expect(screen.getByText("Logged in as Test User")).toBeTruthy();
    });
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
});
