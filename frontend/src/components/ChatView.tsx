import { type KeyboardEvent, useEffect, useRef } from "react";

import type { ChatViewProps } from "../lib/types";
import { FormattedMessage } from "./FormattedMessage";

export function ChatView({ messages, error, loading, onSubmit }: ChatViewProps) {
  const messageListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!messageListRef.current) {
      return;
    }

    messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
  }, [messages, loading]);

  function handleMessageKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) {
      return;
    }

    event.preventDefault();
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <div className="chatPanel">
      <p className="eyebrow">Travel Assistant</p>
      <h1 className="authTitle">Chat</h1>
      <div className="messageList" aria-live="polite" ref={messageListRef}>
        {messages.map((message, index) => (
          <div className={`messageBubble ${message.role}`} key={`${message.role}-${index}`}>
            {message.role === "assistant" ? (
              <FormattedMessage content={message.content} />
            ) : (
              <p>{message.content}</p>
            )}
          </div>
        ))}
        {loading ? (
          <div className="messageBubble assistant">
            <p>Thinking...</p>
          </div>
        ) : null}
      </div>

      <form className="chatForm" onSubmit={onSubmit}>
        <label className="field chatField">
          <span>Message</span>
          <textarea
            name="message"
            placeholder="Ask about destinations, timing, budgets, routes..."
            rows={3}
            onKeyDown={handleMessageKeyDown}
            required
          />
        </label>
        {error ? <p className="formMessage">{error}</p> : null}
        <button className="primaryButton formSubmit" disabled={loading} type="submit">
          Send
        </button>
      </form>
    </div>
  );
}
