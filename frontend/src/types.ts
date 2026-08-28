import type { SyntheticEvent } from "react";

export type HealthResponse = {
  status: string;
  service?: string;
};

export type User = {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type: string;
};

export type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type AuthSubmitHandler = (event: SyntheticEvent<HTMLFormElement>) => void;

export type RegisterRequest = {
  email: string;
  password: string;
  fullName: string;
  inviteCode: string;
};

export type HealthContextValue = {
  health: HealthResponse | null;
  dbHealth: HealthResponse | null;
  backendError: string | null;
  dbError: string | null;
};

export type HomeViewProps = {
  currentUser: User | null;
  onCreateAccount: () => void;
  onStartChat: () => void;
};

export type ProfileViewProps = {
  currentUser: User;
};

export type ChatViewProps = {
  messages: ChatMessage[];
  error: string | null;
  loading: boolean;
  onSubmit: AuthSubmitHandler;
};

export type AuthViewProps = {
  title: string;
  submitLabel: string;
  message: string | null;
  showFullName: boolean;
  switchLabel: string;
  onSubmit: AuthSubmitHandler;
  onSwitch: () => void;
};

export type PasswordInputProps = {
  autoComplete: string;
  name: string;
  visible: boolean;
  onToggle: () => void;
};
