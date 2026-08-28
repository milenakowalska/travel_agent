import type { ChatMessage, HealthResponse, RegisterRequest, TokenResponse, User } from "./types";

const apiUrl = (import.meta.env.VITE_API_URL ?? "/api").replace(/\/$/, "");

async function parseJsonResponse<T>(response: Response, errorMessage: string): Promise<T> {
  if (!response.ok) {
    throw new Error(errorMessage);
  }

  return response.json() as Promise<T>;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(`${apiUrl}/health`);

  return parseJsonResponse(response, `Backend returned ${response.status}`);
}

export async function fetchDbHealth(): Promise<HealthResponse> {
  const response = await fetch(`${apiUrl}/db-health`);

  return parseJsonResponse(response, `Backend returned ${response.status}`);
}

export async function fetchCurrentUser(accessToken: string): Promise<User> {
  const response = await fetch(`${apiUrl}/auth/me`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  return parseJsonResponse(response, "Session expired");
}

export async function login(email: string, password: string): Promise<TokenResponse> {
  const formData = new URLSearchParams();
  formData.set("username", email);
  formData.set("password", password);

  const response = await fetch(`${apiUrl}/auth/login`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: formData,
  });

  return parseJsonResponse(response, "Invalid email or password");
}

export async function register({
  email,
  password,
  fullName,
  inviteCode,
}: RegisterRequest): Promise<void> {
  const response = await fetch(`${apiUrl}/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      email,
      password,
      full_name: fullName || null,
      invite_code: inviteCode || null,
    }),
  });

  if (response.ok) {
    return;
  }

  if (response.status === 409) {
    throw new Error("Email is already registered");
  }

  if (response.status === 403) {
    throw new Error("Invalid invite code");
  }

  throw new Error("Registration failed");
}

export async function logout(refreshToken: string): Promise<void> {
  await fetch(`${apiUrl}/auth/logout`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
}

export async function sendChatMessage(accessToken: string, messages: ChatMessage[]): Promise<ChatMessage> {
  const response = await fetch(`${apiUrl}/chat`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ messages }),
  });

  const data = await parseJsonResponse<{ message: ChatMessage }>(
    response,
    response.status === 401 ? "Please log in again" : "Travel assistant is unavailable",
  );

  return data.message;
}
