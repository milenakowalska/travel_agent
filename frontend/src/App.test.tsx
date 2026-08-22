import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "./App";

describe("App", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve(
              url.endsWith("/db-health")
                ? { status: "ok" }
                : { status: "ok", service: "backend" },
            ),
        }),
      ),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows backend and database health when the API responds", async () => {
    render(<App />);

    await waitFor(() => {
      expect(screen.getByText("backend: ok")).toBeTruthy();
      expect(screen.getByText("database: ok")).toBeTruthy();
    });
  });
});
