import { type ReactNode } from "react";

import { renderInlineFormatting } from "../lib/utils";

export function FormattedMessage({ content }: { content: string }) {
  const blocks: ReactNode[] = [];
  let currentList: { type: "ul" | "ol"; items: ReactNode[] } | null = null;

  function flushList() {
    if (!currentList) {
      return;
    }

    const ListTag = currentList.type;
    blocks.push(
      <ListTag key={`list-${blocks.length}`}>
        {currentList.items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ListTag>,
    );
    currentList = null;
  }

  content.split(/\r?\n/).forEach((line) => {
    const trimmedLine = line.trim();
    if (!trimmedLine) {
      flushList();
      return;
    }

    const bulletMatch = trimmedLine.match(/^[-*]\s+(.+)$/);
    if (bulletMatch) {
      if (currentList?.type !== "ul") {
        flushList();
        currentList = { type: "ul", items: [] };
      }
      currentList.items.push(renderInlineFormatting(bulletMatch[1]));
      return;
    }

    const numberedMatch = trimmedLine.match(/^\d+[.)]\s+(.+)$/);
    if (numberedMatch) {
      if (currentList?.type !== "ol") {
        flushList();
        currentList = { type: "ol", items: [] };
      }
      currentList.items.push(renderInlineFormatting(numberedMatch[1]));
      return;
    }

    flushList();
    blocks.push(<p key={`paragraph-${blocks.length}`}>{renderInlineFormatting(trimmedLine)}</p>);
  });

  flushList();

  return <div className="messageContent">{blocks}</div>;
}
