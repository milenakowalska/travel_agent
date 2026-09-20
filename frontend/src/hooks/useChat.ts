import { type SyntheticEvent, useState } from "react";

import { sendChatMessage } from "../lib/api-calls";
import type { ChatMessage } from "../lib/types";
import { getAccessToken, getChatMessageContent, getErrorMessage } from "../lib/utils";

const initialMessages: ChatMessage[] = [{
  role: "assistant",
  content: "Hi, I am your travel assistant. Tell me where you want to go, when, and what kind of trip you like.",
}];

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSend(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const accessToken = getAccessToken();
    const content = getChatMessageContent(event.currentTarget);
    if (!content || !accessToken || loading) return;

    event.currentTarget.reset();
    setError(null);
    setLoading(true);
    const nextMessages: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(nextMessages);

    try {
      const message = await sendChatMessage(accessToken, nextMessages);
      setMessages((currentMessages) => [...currentMessages, message]);
    } catch (caughtError: unknown) {
      setError(getErrorMessage(caughtError, "Travel assistant is unavailable"));
    } finally {
      setLoading(false);
    }
  }

  return { messages, error, loading, handleSend };
}
