import { useChat } from "../hooks/useChat";
import { ChatView } from "./ChatView";

export function ChatPage() {
  const { messages, error, loading, handleSend } = useChat();

  return <ChatView messages={messages} error={error} loading={loading} onSubmit={handleSend} />;
}
