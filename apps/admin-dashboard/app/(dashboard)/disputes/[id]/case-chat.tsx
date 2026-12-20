"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { formatDate } from "../../../_components/format";
import { Files, Text } from "./case-ui";
import type { ChatPage } from "./types";

/** The full chat, read-only: the latest messages first, older ones on request. */
export function CaseChat({
  disputeId,
  clientName,
  proName,
}: {
  disputeId: string;
  clientName: string;
  proName: string;
}) {
  const chat = useInfiniteQuery({
    queryKey: ["dispute-chat", disputeId],
    initialPageParam: "",
    queryFn: async ({ pageParam }): Promise<ChatPage> => {
      const response = await fetch(
        `/api/disputes/${disputeId}/messages${pageParam ? `?cursor=${encodeURIComponent(pageParam)}` : ""}`,
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      return result.data;
    },
    getNextPageParam: (page) => page.nextCursor ?? undefined,
  });

  // Open at the newest message, as in any chat.
  const box = useRef<HTMLDivElement>(null);
  const loaded = chat.isSuccess;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [loaded]);

  if (chat.isPending) return <p className="text-xs text-[#817d79]">Loading the chat…</p>;
  if (!chat.data) {
    return (
      <p className="text-xs text-[#9a5953]" role="alert">
        {chat.error?.message ?? "The chat couldn't be loaded."}{" "}
        <button
          type="button"
          onClick={() => void chat.refetch()}
          className="cursor-pointer font-semibold underline"
        >
          Try again
        </button>
      </p>
    );
  }

  // Pages come newest first; each page is already oldest to newest.
  const messages = [...chat.data.pages].reverse().flatMap((page) => page.messages);
  if (!messages.length) return <p className="text-xs text-[#817d79]">No messages.</p>;

  return (
    <div ref={box} className="max-h-150 overflow-y-auto pr-1">
      {chat.hasNextPage && (
        <button
          type="button"
          disabled={chat.isFetchingNextPage}
          onClick={() => void chat.fetchNextPage()}
          className="mb-3 h-9 w-full cursor-pointer rounded-xl border border-black/9 text-xs font-semibold hover:bg-[#faf3ef] disabled:opacity-50"
        >
          {chat.isFetchingNextPage ? "Loading…" : "Load older messages"}
        </button>
      )}
      <ul className="grid gap-2">
        {messages.map((message) =>
          message.isEvent || message.senderRole === "SYSTEM" ? (
            <li key={message.id} className="px-6 py-1 text-center text-[11px] text-[#817d79]">
              {message.body ??
                (message.eventType ?? "Event").toLowerCase().replaceAll("_", " ")}{" "}
              · {formatDate(message.createdAt)}
            </li>
          ) : (
            <li
              key={message.id}
              className={`max-w-[85%] rounded-xl p-3 ${
                message.senderRole === "CLIENT"
                  ? "justify-self-start bg-[#faf3ee]"
                  : "justify-self-end bg-[#e8eef4]"
              }`}
            >
              <p className="text-[11px] text-[#817d79]">
                <span className="font-semibold text-[#272624]">
                  {message.senderRole === "CLIENT" ? `${clientName} (client)` : `${proName} (pro)`}
                </span>{" "}
                · {formatDate(message.createdAt)}
              </p>
              {message.body && <Text>{message.body}</Text>}
              <Files files={message.files} />
            </li>
          ),
        )}
      </ul>
    </div>
  );
}
