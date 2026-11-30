"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Download,
  ExternalLink,
  FileText,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import MessageConversation, {
  ChatBubble,
  ChatComposer,
  ChatDivider,
  ChatEvent,
  ChatSpinner,
  StatusBadge,
  type ChatPerson,
} from "@/components/ui/messaging-conversation";
import { Icon } from "../ui/icon";
import type { AgencyChatMessage, AgencyConversation } from "./types";

export function ConversationPanel({
  conversation,
  agencyName,
  onBack,
  onSend,
  onSendFile,
  onAcceptOffer,
  acceptingContractId,
  onTyping,
  otherPartyTyping,
  sending,
  messagesLoading,
  hasMoreMessages,
  loadingMore,
  onLoadMore,
  onCreateMeeting,
  creatingMeeting,
  meetingError,
}: {
  conversation: AgencyConversation;
  agencyName: string;
  onBack: () => void;
  onSend: (text: string) => void;
  onSendFile: (file: File) => void;
  onAcceptOffer: (contractId: string) => void;
  acceptingContractId: string | null;
  onTyping: (isTyping: boolean) => void;
  otherPartyTyping: boolean;
  sending: boolean;
  messagesLoading: boolean;
  hasMoreMessages: boolean;
  loadingMore: boolean;
  onLoadMore: () => void;
  onCreateMeeting: () => void;
  creatingMeeting: boolean;
  meetingError: string;
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [attachmentOpen, setAttachmentOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const userScrolledRef = useRef(false);
  const loadingOlderRef = useRef(false);

  const me: ChatPerson = { name: agencyName };
  const other: ChatPerson = {
    name: conversation.client,
    avatarUrl: conversation.avatarUrl,
    initials: conversation.initials,
  };

  useEffect(() => {
    userScrolledRef.current = false;
    if (loadingOlderRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversation.id, conversation.messages.length]);

  const loadOlder = async () => {
    const container = messagesContainerRef.current;
    if (!container || !hasMoreMessages || loadingMore) return;
    const previousHeight = container.scrollHeight;
    const previousTop = container.scrollTop;
    loadingOlderRef.current = true;
    await onLoadMore();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        container.scrollTop = previousTop + container.scrollHeight - previousHeight;
        loadingOlderRef.current = false;
      }),
    );
  };

  const submit = () => {
    const text = message.trim();
    if (!text || sending || conversation.activeMeeting) return;
    onSend(text);
    setMessage("");
    onTyping(false);
  };

  return (
    <>
      <MessageConversation
        className="min-w-0"
        participant={other}
        leading={
          <Button
            aria-label="Back to inbox"
            className="size-9 lg:hidden"
            onClick={onBack}
            size="icon"
            type="button"
            variant="ghost"
          >
            <ArrowLeft aria-hidden="true" className="size-4" />
          </Button>
        }
        subtitle={
          otherPartyTyping ? (
            "Typing…"
          ) : (
            <>
              <StatusBadge
                status={conversation.online ? "online" : "offline"}
              />{" "}
              {conversation.online ? "online" : "offline"}
            </>
          )
        }
        headerActions={
          <Button
            className={
              conversation.activeMeeting
                ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                : "border-muted-foreground/30"
            }
            disabled={creatingMeeting}
            onClick={onCreateMeeting}
            size="sm"
            type="button"
            variant="outline"
          >
            <Video aria-hidden="true" className="size-4" />
            <span className="hidden sm:inline">
              {creatingMeeting
                ? "Starting…"
                : conversation.activeMeeting
                  ? "Join meeting"
                  : "Create meeting"}
            </span>
          </Button>
        }
        menuActions={[
          {
            label: conversation.contextLabel,
            icon: ExternalLink,
            onSelect: () => router.push(conversation.contextHref),
          },
        ]}
        banner={
          <>
            {meetingError && (
              <div className="shrink-0 border-b border-border bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive">
                {meetingError}
              </div>
            )}
            {conversation.activeMeeting && (
              <div className="flex shrink-0 items-center gap-2 border-b border-border bg-accent px-4 py-2 text-xs font-medium text-accent-foreground">
                <Video aria-hidden="true" className="size-3.5" />
                Meeting in progress — chat is paused until it ends.
              </div>
            )}
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2 text-xs">
              <span className="min-w-0 truncate text-muted-foreground">
                {conversation.contextTitle}
              </span>
              <Link
                href={conversation.contextHref}
                className="shrink-0 font-medium text-foreground underline-offset-4 hover:underline"
              >
                {conversation.contextLabel}
              </Link>
            </div>
          </>
        }
        viewportRef={messagesContainerRef}
        onViewportWheel={() => {
          userScrolledRef.current = true;
        }}
        onViewportTouchStart={() => {
          userScrolledRef.current = true;
        }}
        onViewportScroll={(event) => {
          if (userScrolledRef.current && event.currentTarget.scrollTop <= 40) {
            void loadOlder();
          }
        }}
        footer={
          <ChatComposer
            value={message}
            onChange={(value) => {
              setMessage(value);
              onTyping(Boolean(value.trim()));
            }}
            onBlur={() => onTyping(false)}
            onSubmit={submit}
            onAttach={() => setAttachmentOpen(true)}
            disabled={Boolean(conversation.activeMeeting)}
            sending={sending || !message.trim()}
            placeholder={
              conversation.activeMeeting
                ? "Chat is paused during the meeting…"
                : `Write as ${agencyName}…`
            }
          />
        }
      >
        {loadingMore && <ChatSpinner />}
        {messagesLoading ? (
          <ChatSpinner large />
        ) : conversation.messages.length === 0 ? (
          <p className="py-12 text-center text-xs text-muted-foreground">
            This conversation is ready. Send the first message.
          </p>
        ) : (
          <>
            <ChatDivider label="Conversation" />
            {conversation.messages.map((item) => (
              <TransactionMessage
                key={item.id}
                message={item}
                messages={conversation.messages}
                me={me}
                other={other}
                onAcceptOffer={onAcceptOffer}
                accepting={
                  item.kind === "contract" &&
                  acceptingContractId === item.contractId
                }
              />
            ))}
          </>
        )}
        <div ref={messagesEndRef} />
      </MessageConversation>

      {attachmentOpen && (
        <AttachmentModal
          sending={sending}
          onClose={() => setAttachmentOpen(false)}
          onAttach={(file) => {
            onSendFile(file);
            setAttachmentOpen(false);
          }}
        />
      )}
    </>
  );
}

function TransactionMessage({
  message,
  messages,
  me,
  other,
  onAcceptOffer,
  accepting,
}: {
  message: AgencyChatMessage;
  messages: AgencyChatMessage[];
  me: ChatPerson;
  other: ChatPerson;
  onAcceptOffer: (contractId: string) => void;
  accepting: boolean;
}) {
  if (message.kind === "text") {
    const isMe = message.sender === "agency";
    const repliedMessage = message.replyToId
      ? messages.find((item) => item.id === message.replyToId)
      : undefined;
    return (
      <ChatBubble
        isMe={isMe}
        sender={isMe ? me : other}
        text={message.text}
        time={message.time}
      >
        {repliedMessage && (
          <div
            className={`mb-2 rounded border-l-2 px-2 py-1 ${
              isMe
                ? "border-primary-foreground/40 bg-primary-foreground/10"
                : "border-primary/30 bg-card/70"
            }`}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide opacity-70">
              Replying to
            </p>
            <p className="truncate text-xs opacity-80">
              {repliedMessage.kind === "text"
                ? repliedMessage.text
                : "Previous message"}
            </p>
          </div>
        )}
        {message.attachment && (
          <div
            className={`mb-2 flex items-center gap-2 rounded px-2 py-1.5 ${
              isMe ? "bg-primary-foreground/10" : "bg-card"
            }`}
          >
            <FileText aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-medium">
                {message.attachment.name}
              </span>
              <span className="block text-[10px] opacity-60">
                {message.attachment.size}
              </span>
            </span>
            {message.attachment.url && (
              <a
                href={message.attachment.url}
                target="_blank"
                rel="noreferrer"
                aria-label={`Download ${message.attachment.name}`}
              >
                <Download aria-hidden="true" className="size-4" />
              </a>
            )}
          </div>
        )}
      </ChatBubble>
    );
  }

  if (message.kind === "meeting_ended") {
    return (
      <ChatEvent>
        <span className="flex items-center gap-2 text-xs text-muted-foreground">
          <Video aria-hidden="true" className="size-3.5" />
          Meeting ended · {message.durationMinutes} min
        </span>
      </ChatEvent>
    );
  }

  const eventStyle = {
    contract: {
      icon: "contract" as const,
      eyebrow: "Contract offer",
      tone: "bg-muted text-muted-foreground",
    },
    meeting: {
      icon: "video" as const,
      eyebrow: "Project meeting",
      tone: "bg-muted text-muted-foreground",
    },
    contract_completed: {
      icon: "check-circle" as const,
      eyebrow: "Contract completed",
      tone: "bg-muted text-foreground",
    },
    milestone: {
      icon: "flag" as const,
      eyebrow: "Milestone update",
      tone: "bg-muted text-muted-foreground",
    },
  }[message.kind];

  return (
    <article
      className={`my-4 w-full min-w-0 rounded-lg border border-border bg-card p-4 ${
        message.sender === "agency" ? "ml-auto" : "mr-auto"
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${eventStyle.tone}`}
        >
          <Icon name={eventStyle.icon} size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-muted-foreground">
              {eventStyle.eyebrow}
            </p>
            <span className="text-xs text-muted-foreground">{message.time}</span>
          </div>
          <h3 className="mt-2 text-sm font-semibold">{message.title}</h3>

          {message.kind === "contract" && (
            <>
              <div className="mt-3 rounded-md bg-muted p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  First milestone funded
                </p>
                <p className="mt-1 text-lg font-semibold text-foreground">
                  R{message.amount.toLocaleString()}
                </p>
              </div>
              {message.status === "Awaiting acceptance" ? (
                <>
                  <p className="mt-3 text-xs leading-5 text-muted-foreground">
                    Review the offer carefully. The contract becomes active
                    after you accept it.
                  </p>
                  <div className="mt-4 flex justify-end gap-2 border-t border-border pt-4">
                    <button
                      type="button"
                      disabled={accepting}
                      className="h-9 cursor-pointer rounded-lg border border-border px-4 text-xs font-semibold text-muted-foreground disabled:cursor-not-allowed disabled:opacity-45"
                    >
                      Decline
                    </button>
                    <button
                      type="button"
                      onClick={() => onAcceptOffer(message.contractId)}
                      disabled={!message.contractId || accepting}
                      className="h-9 cursor-pointer rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-55"
                    >
                      {accepting ? "Accepting…" : "Accept offer"}
                    </button>
                  </div>
                </>
              ) : (
                <p className="mt-3 border-t border-border pt-3 text-xs font-semibold text-foreground">
                  {message.status === "Active"
                    ? "Contract accepted · The contract is active"
                    : message.status === "Completed"
                      ? "Contract completed"
                      : "Contract offer declined"}
                </p>
              )}
            </>
          )}

          {message.kind === "contract_completed" && (
            <>
              <div className="mt-3 rounded-md border border-border bg-muted p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Icon
                    name="check-circle"
                    size={18}
                    className="text-foreground"
                  />
                  The contract “{message.title}” was completed.
                </p>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  This contract has been completed. Feedback has been
                  recorded and all remaining payments have been settled.
                </p>
              </div>
              <EventFooter
                detail="Contract completed"
                href={message.href}
                action="View contract"
              />
            </>
          )}

          {message.kind === "meeting" &&
            (message.ended ? (
              <p className="mt-3 border-t border-border pt-3 text-xs font-semibold text-muted-foreground">
                Meeting ended
              </p>
            ) : (
              <EventFooter
                detail={message.startsAt}
                href={message.meetUrl}
                action="Join meeting"
              />
            ))}

          {message.kind === "milestone" && (
            <>
              <div
                className={`mt-3 rounded-md p-4 ${
                  message.status === "Approved" || message.status === "Funded"
                    ? "bg-muted"
                    : message.status === "Changes requested"
                      ? "bg-muted"
                      : "bg-muted"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon
                    name={
                      message.status === "Added"
                        ? "plus"
                        : message.status === "Approved"
                          ? "check-circle"
                          : message.status === "Funded"
                            ? "shield-check"
                            : message.status === "Changes requested"
                              ? "restart-circle"
                              : "upload"
                    }
                    size={18}
                    className={
                      message.status === "Approved" ||
                      message.status === "Funded"
                        ? "text-foreground"
                        : message.status === "Changes requested"
                          ? "text-muted-foreground"
                          : "text-muted-foreground"
                    }
                  />
                  <p className="text-xs font-semibold">
                    {message.status === "Added"
                      ? "Client added a new milestone"
                      : message.status === "Approved"
                        ? "Client accepted your submission"
                        : message.status === "Funded"
                          ? "Client funded and activated this milestone"
                          : message.status === "Changes requested"
                            ? "Client requested modifications"
                            : "Work submitted for client review"}
                  </p>
                </div>
                {(message.status === "Submitted" ||
                  message.status === "Funded") &&
                  message.note && (
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {message.note}
                    </p>
                  )}
                {message.status === "Added" && message.dueDate && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Due {message.dueDate}
                  </p>
                )}
                {message.status === "Submitted" && message.deliveryLink && (
                  <a
                    href={message.deliveryLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-foreground underline"
                  >
                    Open deliverable
                    <Icon name="arrow" size={12} />
                  </a>
                )}
              </div>
              <EventFooter
                detail={
                  message.amount
                    ? `R${message.amount.toLocaleString()} · ${message.status}`
                    : message.status
                }
                href={message.href}
                action="View contract"
              />
            </>
          )}
        </div>
      </div>
    </article>
  );
}

function EventFooter({
  detail,
  href,
  action,
}: {
  detail: string;
  href: string;
  action: string;
}) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
      <span className="truncate text-xs font-medium text-muted-foreground">
        {detail}
      </span>
      <Link
        href={href}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
      >
        {action}
        <Icon name="arrow" size={12} />
      </Link>
    </div>
  );
}

function AttachmentModal({
  sending,
  onClose,
  onAttach,
}: {
  sending: boolean;
  onClose: () => void;
  onAttach: (file: File) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");

  const chooseFile = (nextFile?: File) => {
    setFile(null);
    setError("");
    if (!nextFile) return;
    const allowedTypes = [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "text/plain",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(nextFile.type)) {
      setError("Use PDF, DOCX, PNG, JPG, or TXT files only.");
      return;
    }
    if (nextFile.size > 5 * 1024 * 1024) {
      setError("The maximum attachment size is 5 MB.");
      return;
    }
    setFile(nextFile);
  };

  return (
    <div className="fixed inset-0 z-90 grid place-items-center bg-black/50 p-5 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-lg bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-muted text-foreground">
            <Icon name="paperclip" size={23} />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close attachment modal"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border"
          >
            <Icon name="close" size={19} />
          </button>
        </div>
        <h2 className="mt-4 text-xl font-semibold">Add an attachment</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Review the file before sharing it in this conversation.
        </p>
        <label className="mt-5 flex cursor-pointer flex-col items-center rounded-lg border border-dashed border-border bg-muted px-5 py-8 text-center">
          <Icon name="upload" size={25} className="text-foreground" />
          <span className="mt-2 text-sm font-semibold">Choose a file</span>
          <span className="mt-1 text-xs text-muted-foreground">
            PDF, DOCX, PNG, JPG, or TXT · Maximum 5 MB
          </span>
          <input
            type="file"
            accept=".pdf,.docx,.png,.jpg,.jpeg,.txt"
            className="sr-only"
            onChange={(event) => chooseFile(event.target.files?.[0])}
          />
        </label>
        {file && (
          <div className="mt-4 flex items-center gap-3 rounded-md bg-muted p-3">
            <Icon name="proposal" size={21} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{file.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {(file.size / 1024 / 1024).toFixed(1)} MB
              </p>
            </div>
            <Icon name="verified" size={19} className="text-foreground" />
          </div>
        )}
        {error && (
          <p role="alert" className="mt-3 text-xs font-medium text-destructive">
            {error}
          </p>
        )}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-10 cursor-pointer rounded-md border border-border px-4 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => file && onAttach(file)}
            disabled={!file || sending}
            className="h-10 cursor-pointer rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            {sending ? "Uploading…" : "Attach file"}
          </button>
        </div>
      </div>
    </div>
  );
}
