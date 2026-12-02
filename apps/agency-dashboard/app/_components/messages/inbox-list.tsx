"use client";

import { MessageSquare, Search } from "lucide-react";
import { Card } from "@/components/ui/card";
import {
  ChatAvatar,
  StatusBadge,
} from "@/components/ui/messaging-conversation";
import type { AgencyConversation } from "./types";

export function InboxList({
  conversations,
  activeId,
  search,
  onSearch,
  onSelect,
  loading,
}: {
  conversations: AgencyConversation[];
  activeId: string | null;
  search: string;
  onSearch: (value: string) => void;
  onSelect: (conversation: AgencyConversation) => void;
  loading: boolean;
}) {
  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden shadow-none">
      <header className="shrink-0 border-b border-border px-4 py-3">
        <h1 className="font-semibold text-base">Messages</h1>
        <p className="text-muted-foreground text-xs">Company conversations</p>
        <label className="mt-3 flex h-9 items-center gap-2 rounded-md border border-input px-3 focus-within:ring-2 focus-within:ring-ring">
          <Search
            aria-hidden="true"
            className="size-4 text-muted-foreground"
          />
          <span className="sr-only">Search conversations</span>
          <input
            value={search}
            onChange={(event) => onSearch(event.target.value)}
            placeholder="Search conversations"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {loading ? (
          <div
            className="grid gap-3 p-2"
            aria-label="Loading conversations"
            aria-busy="true"
          >
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="flex animate-pulse gap-3">
                <div className="size-10 shrink-0 rounded-full bg-muted" />
                <div className="flex-1">
                  <div className="h-3 w-2/3 rounded-full bg-muted" />
                  <div className="mt-2 h-2.5 w-1/2 rounded-full bg-muted" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            {conversations.map((conversation) => {
              const active = conversation.id === activeId;
              return (
                <button
                  key={conversation.id}
                  type="button"
                  onClick={() => onSelect(conversation)}
                  className={`flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                    active ? "bg-accent" : "hover:bg-accent/60"
                  }`}
                >
                  <span className="relative shrink-0">
                    <ChatAvatar
                      person={{
                        name: conversation.client,
                        avatarUrl: conversation.avatarUrl,
                        initials: conversation.initials,
                      }}
                    />
                    <span className="absolute -right-0.5 -bottom-0.5 flex">
                      <StatusBadge
                        status={conversation.online ? "online" : "offline"}
                      />
                    </span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0 truncate font-semibold text-sm">
                        {conversation.client}
                      </span>
                      <span className="shrink-0 text-muted-foreground text-xs">
                        {conversation.lastMessageTime}
                      </span>
                    </span>
                    <span className="block truncate text-muted-foreground text-xs">
                      {conversation.contextTitle}
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <span
                        className={`min-w-0 truncate text-sm ${
                          conversation.unread ? "font-semibold" : ""
                        }`}
                      >
                        {conversation.lastMessage}
                      </span>
                      {conversation.unread > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">
                          {conversation.unread}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              );
            })}

            {!conversations.length && (
              <div className="grid min-h-64 place-items-center px-6 py-12 text-center">
                <div>
                  <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent">
                    <MessageSquare aria-hidden="true" className="size-5" />
                  </span>
                  <h2 className="mt-4 font-semibold text-sm">
                    No results available
                  </h2>
                  <p className="mt-1.5 text-muted-foreground text-xs">
                    {search
                      ? `No conversations match "${search}".`
                      : "No conversations yet."}
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </Card>
  );
}
