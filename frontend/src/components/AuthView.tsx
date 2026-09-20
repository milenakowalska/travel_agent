import { useState } from "react";

import { EyeIcon } from "../icons/EyeIcon";
import type { AuthViewProps, PasswordInputProps } from "../lib/types";

export function AuthView({
  title,
  submitLabel,
  message,
  showFullName,
  switchLabel,
  onSubmit,
  onSwitch,
}: AuthViewProps) {
  const [showPassword, setShowPassword] = useState(false);
  const [showRepeatPassword, setShowRepeatPassword] = useState(false);

  return (
    <div className="authPanel">
      <p className="eyebrow">Travel Agent</p>
      <h1 className="authTitle">{title}</h1>
      <form className="authForm" onSubmit={onSubmit}>
        {showFullName ? (
          <label className="field">
            <span>Full name</span>
            <input name="full_name" type="text" autoComplete="name" />
          </label>
        ) : null}

        <label className="field">
          <span>Email</span>
          <input name="email" type="email" autoComplete="email" required />
        </label>

        <label className="field">
          <span>Password</span>
          <PasswordInput
            autoComplete={showFullName ? "new-password" : "current-password"}
            name="password"
            visible={showPassword}
            onToggle={() => setShowPassword((visible) => !visible)}
          />
        </label>

        {showFullName ? (
          <label className="field">
            <span>Repeat password</span>
            <PasswordInput
              autoComplete="new-password"
              name="repeat_password"
              visible={showRepeatPassword}
              onToggle={() => setShowRepeatPassword((visible) => !visible)}
            />
          </label>
        ) : null}

        {showFullName ? (
          <label className="field">
            <span>Invite code</span>
            <input name="invite_code" type="text" autoComplete="off" />
          </label>
        ) : null}

        {message ? <p className="formMessage">{message}</p> : null}

        <button className="primaryButton formSubmit" type="submit">
          {submitLabel}
        </button>
      </form>

      <button className="navButton switchButton" type="button" onClick={onSwitch}>
        {switchLabel}
      </button>
    </div>
  );
}

function PasswordInput({ autoComplete, name, visible, onToggle }: PasswordInputProps) {
  return (
    <div className="passwordInput">
      <input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} required />
      <button
        aria-label={visible ? "Hide password" : "Show password"}
        className="iconButton"
        type="button"
        onClick={onToggle}
      >
        <EyeIcon hidden={visible} />
      </button>
    </div>
  );
}
