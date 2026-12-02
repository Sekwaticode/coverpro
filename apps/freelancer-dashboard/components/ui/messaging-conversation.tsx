"use client";

import * as React from "react";
import {
  Copy,
  Flag,
  MoreHorizontal,
  MoreVertical,
  Paperclip,
  Reply,
  SendHorizontal,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

export type ChatStatus = "online" | "dnd" | "offline";

export type ChatPerson = {
  name: string;
  avatarUrl?: string | null;
  initials?: string;
};

export type ChatMenuAction = {
  label: string;
  icon?: LucideIcon;
  onSelect: () => void;
  tone?: "default" | "destructive" | "warning";
  disabled?: boolean;
};

const STATUS_COLORS: Record<ChatStatus, string> = {
  online: "bg-green-500",
  dnd: "bg-red-500",
  offline: "bg-gray-400",
};

const TONE_CLASSES: Record<NonNullable<ChatMenuAction["tone"]>, string> = {
  default: "",
  destructive: "text-destructive focus:text-destructive",
  warning: "text-yellow-600 focus:text-yellow-600",
};

function initialsOf(person: ChatPerson) {
  if (person.initials) return person.initials;
  return (
    person.name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "?"
  );
}

export function StatusBadge({ status }: { status: ChatStatus }) {
  return (
    <span
      aria-label={status}
      className={cn(
        "inline-block size-3 rounded-full border-2 border-card",
        STATUS_COLORS[status],
      )}
      title={status.charAt(0).toUpperCase() + status.slice(1)}
    />
  );
}

export function ChatAvatar({
  person,
  className,
}: {
  person: ChatPerson;
  className?: string;
}) {
  return (
    <Avatar className={className}>
      {person.avatarUrl ? (
        <AvatarImage alt={person.name} src={person.avatarUrl} />
      ) : null}
      <AvatarFallback className="bg-primary text-xs font-semibold text-primary-foreground">
        {initialsOf(person)}
      </AvatarFallback>
    </Avatar>
  );
}

// User actions block (conversation header)
function UserActionsMenu({ actions }: { actions: ChatMenuAction[] }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Conversation actions"
          className="border-muted-foreground/30"
          size="icon"
          type="button"
          variant="outline"
        >
          <MoreVertical
            aria-hidden="true"
            className="size-4"
            focusable="false"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-44 rounded-lg bg-popover p-1 shadow-xl"
      >
        <div className="flex flex-col gap-1">
          {actions.map((action) => {
            const ActionIcon = action.icon;
            return (
              <DropdownMenuItem
                className={cn(
                  "cursor-pointer gap-2 rounded",
                  TONE_CLASSES[action.tone ?? "default"],
                )}
                disabled={action.disabled}
                key={action.label}
                onSelect={action.onSelect}
              >
                {ActionIcon ? (
                  <ActionIcon
                    aria-hidden="true"
                    className="size-4"
                    focusable="false"
                  />
                ) : null}
                <span className="font-medium text-xs">{action.label}</span>
              </DropdownMenuItem>
            );
          })}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Message actions block (single message, on hover)
function MessageActions({
  isMe,
  text,
  onReply,
  onDelete,
  onReport,
}: {
  isMe: boolean;
  text?: string;
  onReply?: () => void;
  onDelete?: () => void;
  onReport?: () => void;
}) {
  const itemClass = "cursor-pointer gap-2 rounded px-2 py-1 text-xs";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          aria-label="Message actions"
          className="size-7 rounded bg-card hover:bg-accent"
          size="icon"
          type="button"
          variant="ghost"
        >
          <MoreHorizontal
            aria-hidden="true"
            className="size-3.5"
            focusable="false"
          />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="center"
        className="w-40 rounded-lg bg-popover p-1 shadow-xl"
      >
        <div className="flex flex-col gap-1">
          {onReply ? (
            <DropdownMenuItem className={itemClass} onSelect={onReply}>
              <Reply aria-hidden="true" className="size-3" focusable="false" />
              <span>Reply</span>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem
            className={itemClass}
            disabled={!text}
            onSelect={() => {
              if (text) void navigator.clipboard?.writeText(text);
            }}
          >
            <Copy aria-hidden="true" className="size-3" focusable="false" />
            <span>Copy</span>
          </DropdownMenuItem>
          {isMe && onDelete ? (
            <DropdownMenuItem
              className={cn(itemClass, TONE_CLASSES.destructive)}
              onSelect={onDelete}
            >
              <Trash2 aria-hidden="true" className="size-3" focusable="false" />
              <span>Delete</span>
            </DropdownMenuItem>
          ) : null}
          {!isMe && onReport ? (
            <DropdownMenuItem
              className={cn(itemClass, TONE_CLASSES.warning)}
              onSelect={onReport}
            >
              <Flag aria-hidden="true" className="size-3" focusable="false" />
              <span>Report</span>
            </DropdownMenuItem>
          ) : null}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A single chat bubble in the style of the conversation transcript. */
export function ChatBubble({
  isMe,
  sender,
  time,
  dateTime,
  text,
  children,
  onReply,
  onDelete,
  onReport,
}: {
  isMe: boolean;
  sender: ChatPerson;
  time: string;
  dateTime?: string;
  text?: string;
  /** Extra content rendered inside the bubble (reply quotes, attachments…). */
  children?: React.ReactNode;
  onReply?: () => void;
  onDelete?: () => void;
  onReport?: () => void;
}) {
  return (
    <div
      className={cn(
        "group my-4 flex gap-2",
        isMe ? "justify-end" : "justify-start",
      )}
    >
      <div
        className={cn(
          "flex max-w-[80%] items-start gap-2",
          isMe ? "flex-row-reverse" : undefined,
        )}
      >
        <ChatAvatar className="size-8" person={sender} />
        <div className="min-w-0">
          <div
            className={cn(
              "rounded-md px-3 py-2 text-sm",
              isMe
                ? "bg-primary text-primary-foreground"
                : "bg-accent text-foreground",
            )}
          >
            {children}
            {text ? (
              <p className="whitespace-pre-wrap break-words">{text}</p>
            ) : null}
          </div>
          <div className="mt-1 flex items-center gap-2">
            <time
              aria-label={`Sent at ${time}`}
              className="text-muted-foreground text-xs"
              dateTime={dateTime}
            >
              {time}
            </time>
            <div className="opacity-0 transition-all focus-within:opacity-100 group-hover:opacity-100">
              <MessageActions
                isMe={isMe}
                onDelete={onDelete}
                onReply={onReply}
                onReport={onReport}
                text={text}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Full-width row for system events (contracts, payments, meetings…). */
export function ChatEvent({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("my-4 flex justify-center", className)}>{children}</div>;
}

export function ChatDivider({ label }: { label: React.ReactNode }) {
  return (
    <div className="my-4 flex items-center gap-3">
      <span className="h-px flex-1 bg-border" />
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function ChatSpinner({ large = false }: { large?: boolean }) {
  return (
    <div className={cn("flex justify-center", large ? "py-12" : "py-2")}>
      <span
        className={cn(
          "animate-spin rounded-full border-2 border-border border-t-primary",
          large ? "size-6" : "size-5",
        )}
      />
    </div>
  );
}

/** Message composer that matches the conversation card. */
export function ChatComposer({
  value,
  onChange,
  onBlur,
  onSubmit,
  onAttach,
  disabled = false,
  sending = false,
  placeholder = "Type a message…",
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  onSubmit: () => void;
  onAttach?: () => void;
  disabled?: boolean;
  sending?: boolean;
  placeholder?: string;
  /** Optional content above the input (e.g. a reply preview). */
  children?: React.ReactNode;
}) {
  return (
    <div className="shrink-0 border-t border-border bg-card px-4 py-3">
      {children}
      <div className="flex items-end gap-2">
        {onAttach ? (
          <Button
            aria-label="Attach file"
            className="border-muted-foreground/30"
            disabled={disabled}
            onClick={onAttach}
            size="icon"
            type="button"
            variant="outline"
          >
            <Paperclip aria-hidden="true" className="size-4" />
          </Button>
        ) : null}
        <textarea
          className="min-h-10 min-w-0 flex-1 resize-none rounded-md border border-input bg-card px-3 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-60"
          disabled={disabled}
          onBlur={onBlur}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              onSubmit();
            }
          }}
          placeholder={placeholder}
          rows={1}
          value={value}
        />
        <Button
          aria-label="Send message"
          disabled={disabled || sending}
          onClick={onSubmit}
          size="icon"
          type="button"
        >
          <SendHorizontal aria-hidden="true" className="size-4" />
        </Button>
      </div>
    </div>
  );
}

export default function MessageConversation({
  className,
  participant,
  leading,
  status,
  subtitle,
  headerActions,
  menuActions,
  banner,
  children,
  footer,
  viewportRef,
  onViewportScroll,
  onViewportWheel,
  onViewportTouchStart,
}: {
  className?: string;
  participant: ChatPerson;
  /** Rendered before the avatar (e.g. a mobile back button). */
  leading?: React.ReactNode;
  status?: ChatStatus;
  /** Replaces the status text under the name (e.g. "Typing…"). */
  subtitle?: React.ReactNode;
  headerActions?: React.ReactNode;
  menuActions?: ChatMenuAction[];
  /** Strips rendered between the header and the transcript. */
  banner?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  viewportRef?: React.Ref<HTMLDivElement>;
  onViewportScroll?: React.UIEventHandler<HTMLDivElement>;
  onViewportWheel?: React.WheelEventHandler<HTMLDivElement>;
  onViewportTouchStart?: React.TouchEventHandler<HTMLDivElement>;
}) {
  return (
    <Card
      className={cn(
        "flex h-full min-h-0 w-full grow flex-col gap-0 overflow-hidden shadow-none",
        className,
      )}
    >
      {/* Header */}
      <CardHeader className="sticky top-0 z-10 flex shrink-0 flex-row items-center justify-between gap-2 space-y-0 border-b border-border bg-card px-4 py-2">
        <div className="flex min-w-0 items-center gap-3 pt-1">
          {leading}
          <div className="relative">
            <ChatAvatar person={participant} />
          </div>
          <div className="flex min-w-0 flex-col">
            <div className="truncate font-semibold text-base">
              {participant.name}
            </div>
            <div className="flex items-center gap-1 text-muted-foreground text-xs">
              {subtitle ?? (
                <>
                  {status ? <StatusBadge status={status} /> : null}{" "}
                  {status}
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {headerActions}
          {menuActions?.length ? <UserActionsMenu actions={menuActions} /> : null}
        </div>
      </CardHeader>

      {banner}

      {/* Messages */}
      <CardContent className="min-h-0 flex-1 p-0">
        <ScrollArea
          aria-label="Conversation transcript"
          className="h-full max-h-full bg-card"
          role="log"
          viewportClassName="px-4 py-2 [&>div]:!block"
          viewportProps={{
            onScroll: onViewportScroll,
            onTouchStart: onViewportTouchStart,
            onWheel: onViewportWheel,
          }}
          viewportRef={viewportRef}
        >
          {children}
        </ScrollArea>
      </CardContent>

      {footer}
    </Card>
  );
}
