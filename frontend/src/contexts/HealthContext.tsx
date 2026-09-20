import { createContext, type ReactNode, useContext, useEffect, useState } from "react";

import { fetchDbHealth, fetchHealth } from "../lib/api-calls";
import type { HealthContextValue, HealthResponse } from "../lib/types";
import { getErrorMessage } from "../lib/utils";

const HealthContext = createContext<HealthContextValue | null>(null);

export function HealthProvider({ children }: { children: ReactNode }) {
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [dbHealth, setDbHealth] = useState<HealthResponse | null>(null);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [dbError, setDbError] = useState<string | null>(null);

  useEffect(() => {
    async function loadHealth() {
      try {
        const data = await fetchHealth();
        setHealth(data);
        setBackendError(null);
      } catch (error: unknown) {
        setHealth(null);
        setBackendError(getErrorMessage(error, "Unknown error"));
      }
    }

    void loadHealth();
  }, []);

  useEffect(() => {
    async function loadDbHealth() {
      try {
        const data = await fetchDbHealth();
        setDbHealth(data);
        setDbError(null);
      } catch (error: unknown) {
        setDbHealth(null);
        setDbError(getErrorMessage(error, "Unknown error"));
      }
    }

    void loadDbHealth();
  }, []);

  return (
    <HealthContext.Provider value={{ health, dbHealth, backendError, dbError }}>
      {children}
    </HealthContext.Provider>
  );
}

export function useHealth() {
  const context = useContext(HealthContext);

  if (!context) {
    throw new Error("useHealth must be used inside HealthProvider");
  }

  return context;
}
