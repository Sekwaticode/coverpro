"use client";

import { Icon } from "@iconify/react";
import { useAuth, useUser } from "@clerk/nextjs";
import {
  Download,
  ExternalLink,
  FileText,
  Search,
  ShieldCheck,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import MessageConversation, {
  ChatAvatar,
  ChatBubble,
  ChatComposer,
  ChatDivider,
  ChatEvent,
  ChatSpinner,
  StatusBadge,
  type ChatPerson,
} from "@/components/ui/messaging-conversation";
import {
  type InfiniteData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { format } from "timeago.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { playIncomingMessageSound } from "../hooks/message-sound";
import { markConversationLocallyRead } from "../hooks/use-unread-messages";
import {
  type FreelancerConversation,
  type FreelancerMessage,
} from "../_components/messages/types";

type ApiConversation = {
  id: string;
  jobId: string | null;
  contractId: string | null;
  contractStatus: string | null;
  unreadCount: number;
  jobTitle: string | null;
  lastMessageAt: string | null;
  lastAttachmentName: string | null;
  lastMessage: { body: string | null; eventType: string | null } | null;
  participants: Array<{
    accountId: string | null;
    agencyId: string | null;
    participantType: string;
    name: string;
    avatarUrl: string | null;
  }>;
  activeMeeting: { id: string; joinUrl: string; startedAt: string } | null;
};

type ApiMessage = {
  id: string;
  senderId: string | null;
  messageType: string;
  body: string | null;
  eventType: string | null;
  eventPayload: Record<string, unknown> | null;
  createdAt: string;
  replyToMessageId: string | null;
  attachments: Array<{
    file_name: string;
    file_url: string;
    file_size: number;
    mime_type: string;
  }>;
};

type MessagePage = { messages: ApiMessage[]; nextCursor: string | null };

const updateLatestMessages = (
  current: InfiniteData<MessagePage> | undefined,
  update: (messages: ApiMessage[]) => ApiMessage[],
): InfiniteData<MessagePage> =>
  current
    ? {
        ...current,
        pages: current.pages.map((page, index) =>
          index === 0 ? { ...page, messages: update(page.messages) } : page,
        ),
      }
    : {
        pages: [{ messages: update([]), nextCursor: null }],
        pageParams: [undefined],
      };

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("File could not be read."));
    reader.readAsDataURL(file);
  });

export function MessagesDashboard({
  conversationId,
}: {
  conversationId?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { getToken, userId } = useAuth();
  const { user } = useUser();
  const me: ChatPerson = {
    name: user?.fullName || "You",
    avatarUrl: user?.imageUrl,
  };
  const [search, setSearch] = useState("");
  const [draft, setDraft] = useState("");
  const [attachmentOpen, setAttachmentOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [sending, setSending] = useState(false);
  const [socketReady, setSocketReady] = useState(false);
  const [acceptingContractId, setAcceptingContractId] = useState<string | null>(
    null,
  );
  const [onlineUsers, setOnlineUsers] = useState<Set<string>>(new Set());
  const [typingUser, setTypingUser] = useState<{
    conversationId: string;
    userId: string;
  } | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const loadingOlderRef = useRef(false);
  const userScrolledMessagesRef = useRef(false);
  const markedReadRef = useRef<string | null>(null);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void getToken().then((token) => {
      if (!active || !token) return;
      const socket = io(new URL(process.env.NEXT_PUBLIC_SERVER_URI!).origin, {
        auth: { token, role: "freelancer" },
      });
      socketRef.current = socket;
      socket.on("connect", () => setSocketReady(true));
      socket.on("disconnect", () => setSocketReady(false));
      socket.on("presence:snapshot", ({ userIds }: { userIds: string[] }) =>
        setOnlineUsers(new Set(userIds)),
      );
      socket.on(
        "presence:update",
        ({
          userId: changedUserId,
          online,
        }: {
          userId: string;
          online: boolean;
        }) =>
          setOnlineUsers((current) => {
            const next = new Set(current);
            online ? next.add(changedUserId) : next.delete(changedUserId);
            return next;
          }),
      );
      socket.on(
        "conversation:update",
        ({
          conversationId: changedConversationId,
          messagesChanged,
          senderId,
        }: {
          conversationId: string;
          messagesChanged?: boolean;
          senderId?: string | null;
        }) => {
          if (senderId !== userId) playIncomingMessageSound();
          void queryClient.invalidateQueries({
            queryKey: ["freelancer-conversations"],
          });
          if (messagesChanged !== false)
            void queryClient.invalidateQueries({
              queryKey: ["conversation-messages", changedConversationId],
            });
        },
      );
      socket.on(
        "typing:update",
        ({
          conversationId,
          userId,
          isTyping,
        }: {
          conversationId: string;
          userId: string;
          isTyping: boolean;
        }) => setTypingUser(isTyping ? { conversationId, userId } : null),
      );
    });
    return () => {
      active = false;
      socketRef.current?.disconnect();
      socketRef.current = null;
      setSocketReady(false);
    };
  }, [conversationId, getToken, queryClient, userId]);

  const { data: inbox, isLoading: inboxLoading } = useQuery<{
    conversations: ApiConversation[];
    totalUnread: number;
  }>({
    queryKey: ["freelancer-conversations"],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations?role=freelancer`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      return result.data;
    },
  });

  const selectedConversation = inbox?.conversations.find(
    ({ id }) => id === conversationId,
  );
  const {
    data: messageData,
    isLoading: messagesLoading,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteQuery<MessagePage>({
    queryKey: ["conversation-messages", conversationId],
    enabled: Boolean(selectedConversation),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    queryFn: async ({ pageParam }) => {
      const token = await getToken();
      const cursor =
        typeof pageParam === "string"
          ? `&cursor=${encodeURIComponent(pageParam)}`
          : "";
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${conversationId}/messages?role=freelancer${cursor}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      return result.data;
    },
  });
  const loadedMessages = useMemo(
    () =>
      (messageData?.pages ?? [])
        .slice()
        .reverse()
        .flatMap((page) => page.messages),
    [messageData?.pages],
  );

  const conversations: FreelancerConversation[] = useMemo(
    () =>
      (inbox?.conversations ?? []).map((conversation) => {
        const person = conversation.participants.find(
          ({ accountId }) => accountId !== userId,
        );
        return {
          id: conversation.id,
          person: person?.name ?? "Client",
          avatarUrl: person?.avatarUrl,
          initials: (person?.name ?? "Client")
            .split(" ")
            .map((part) => part[0])
            .join("")
            .slice(0, 2),
          accountType: "Client",
          context: conversation.jobTitle ?? "Direct conversation",
          contextHref:
            conversation.contractStatus === "ACTIVE" && conversation.contractId
              ? `/contracts?contractId=${conversation.contractId}`
              : conversation.jobId
                ? `/jobs/${conversation.jobId}`
                : "/",
          contextLabel:
            conversation.contractStatus === "ACTIVE"
              ? "View contract details"
              : "View project details",
          online: person
            ? onlineUsers.has(person.agencyId ?? person.accountId ?? "")
            : false,
          unread:
            conversation.id === conversationId ? 0 : conversation.unreadCount,
          lastMessage:
            conversation.lastMessage?.body ??
            conversation.lastMessage?.eventType ??
            (conversation.lastAttachmentName
              ? `Attachment – ${conversation.lastAttachmentName}`
              : null) ??
            "Conversation started",
          time: conversation.lastMessageAt
            ? format(conversation.lastMessageAt)
            : "New",
          messages: [],
          activeMeeting: conversation.activeMeeting,
        };
      }),
    [conversationId, inbox, onlineUsers, userId],
  );

  const selectedBase = conversations.find(({ id }) => id === conversationId);
  const contractStatuses = new Map<string, "Active" | "Declined" | "Completed">();
  const endedMeetingIds = new Set<string>();
  loadedMessages.forEach((message) => {
    if (
      message.messageType === "SYSTEM_EVENT" &&
      (message.eventType === "CONTRACT_ACCEPTED" ||
        message.eventType === "CONTRACT_DECLINED" ||
        message.eventType === "CONTRACT_COMPLETED")
    ) {
      const contractId = (message.eventPayload as { contractId?: string } | null)
        ?.contractId;
      if (contractId) {
        contractStatuses.set(
          contractId,
          message.eventType === "CONTRACT_COMPLETED"
            ? "Completed"
            : message.eventType === "CONTRACT_ACCEPTED"
              ? "Active"
              : "Declined",
        );
      }
    }
    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "MEETING_ENDED"
    ) {
      const meetingId = (message.eventPayload as { meetingId?: string } | null)
        ?.meetingId;
      if (meetingId) endedMeetingIds.add(meetingId);
    }
  });
  const selectedMessages: FreelancerMessage[] = (
    loadedMessages
  )
    .filter(
      (message) =>
        !(
          message.messageType === "SYSTEM_EVENT" &&
          (message.eventType === "CONTRACT_ACCEPTED" ||
            message.eventType === "CONTRACT_DECLINED")
        ),
    )
    .map((message) => {
    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "CONTRACT_COMPLETED"
    ) {
      const payload = message.eventPayload as {
        contractId?: string;
        title?: string;
      } | null;
      return {
        id: message.id,
        kind: "contract_completed",
        sender: "system",
        contractId: payload?.contractId,
        title: payload?.title ?? "Contract completed",
        href: payload?.contractId
          ? `/contracts?contractId=${payload.contractId}`
          : "/contracts",
        time: format(message.createdAt),
      };
    }

    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "CONTRACT_OFFER"
    ) {
      const payload = message.eventPayload as {
        contractId?: string;
        title?: string;
        firstMilestone?: { amount?: number };
      } | null;
      const contractId = payload?.contractId ?? "";
      return {
        id: message.id,
        kind: "contract",
        contractId,
        sender: "client",
        title: payload?.title ?? "Contract offer",
        amount: Number(payload?.firstMilestone?.amount ?? 0),
        status: contractStatuses.get(contractId) ?? "Awaiting acceptance",
        href: payload?.contractId
          ? `/contracts?contractId=${payload.contractId}`
          : "/contracts",
        time: format(message.createdAt),
      };
    }

    if (
      message.messageType === "SYSTEM_EVENT" &&
      (message.eventType === "MILESTONE_SUBMITTED" ||
        message.eventType === "MILESTONE_ADDED" ||
        message.eventType === "MILESTONE_FUNDED" ||
        message.eventType === "MILESTONE_APPROVED" ||
        message.eventType === "MILESTONE_CHANGES_REQUESTED")
    ) {
      const payload = message.eventPayload as {
        contractId?: string;
        milestoneTitle?: string;
        amount?: number;
        submissionMessage?: string;
        submissionDeliveryLink?: string | null;
        requirements?: string | null;
        dueDate?: string;
      } | null;
      return {
        id: message.id,
        kind: "milestone",
        sender:
          message.eventType === "MILESTONE_SUBMITTED" ? "talent" : "client",
        title: payload?.milestoneTitle ?? "Milestone update",
        amount: Number(payload?.amount ?? 0),
        status:
          message.eventType === "MILESTONE_APPROVED"
            ? "Approved"
            : message.eventType === "MILESTONE_CHANGES_REQUESTED"
              ? "Changes requested"
              : message.eventType === "MILESTONE_ADDED"
                ? "Added"
              : message.eventType === "MILESTONE_FUNDED"
                ? "Funded"
                : "Submitted",
        href: payload?.contractId
          ? `/contracts?contractId=${payload.contractId}`
          : "/contracts",
        time: format(message.createdAt),
        note: payload?.submissionMessage ?? payload?.requirements ?? undefined,
        deliveryLink: payload?.submissionDeliveryLink ?? undefined,
        dueDate: payload?.dueDate,
      };
    }

    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "MEETING_STARTED"
    ) {
      const payload = message.eventPayload as {
        joinUrl?: string;
        meetingId?: string;
      } | null;
      return {
        id: message.id,
        kind: "meeting",
        sender: message.senderId === userId ? "talent" : "client",
        title: "Video meeting",
        startsAt: `Started ${format(message.createdAt)}`,
        meetUrl: payload?.joinUrl ?? "",
        ended: payload?.meetingId
          ? endedMeetingIds.has(payload.meetingId)
          : false,
        time: format(message.createdAt),
      };
    }

    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "MEETING_ENDED"
    ) {
      const payload = message.eventPayload as {
        durationMinutes?: number;
      } | null;
      return {
        id: message.id,
        kind: "meeting_ended",
        durationMinutes: payload?.durationMinutes ?? 0,
        time: format(message.createdAt),
      };
    }

      return {
      id: message.id,
      kind: "text",
      sender: message.senderId === userId ? "talent" : "client",
      text: message.body ?? "Shared an attachment.",
      time: format(message.createdAt),
      replyToId: message.replyToMessageId ?? undefined,
      attachment: message.attachments[0]
        ? {
            name: message.attachments[0].file_name,
            size: `${(message.attachments[0].file_size / 1024 / 1024).toFixed(1)} MB`,
            type: message.attachments[0].mime_type,
            url: message.attachments[0].file_url,
          }
        : undefined,
      };
    });
  const selected = selectedBase
    ? { ...selectedBase, messages: selectedMessages }
    : undefined;

  useEffect(() => {
    userScrolledMessagesRef.current = false;
    if (loadingOlderRef.current) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [conversationId, selectedMessages.length]);

  const loadOlderMessages = async () => {
    const container = messagesContainerRef.current;
    if (!container || !hasNextPage || isFetchingNextPage) return;
    const previousHeight = container.scrollHeight;
    const previousTop = container.scrollTop;
    loadingOlderRef.current = true;
    await fetchNextPage();
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        container.scrollTop =
          previousTop + container.scrollHeight - previousHeight;
        loadingOlderRef.current = false;
      }),
    );
  };

  const filtered = useMemo(
    () =>
      conversations.filter((item) =>
        `${item.person} ${item.context}`
          .toLowerCase()
          .includes(search.toLowerCase()),
      ),
    [conversations, search],
  );

  useEffect(() => {
    const lastMessage = loadedMessages.findLast(
      ({ id }) => !id.startsWith("optimistic-"),
    );
    if (!selectedConversation || !lastMessage) return;
    const readKey = `${selectedConversation.id}:${lastMessage.id}`;
    if (markedReadRef.current === readKey) return;
    markedReadRef.current = readKey;
    markConversationLocallyRead(selectedConversation.id);
    queryClient.setQueryData<{
      conversations: ApiConversation[];
      totalUnread: number;
    }>(["freelancer-conversations"], (current) =>
      current
        ? {
            ...current,
            totalUnread: Math.max(
              0,
              current.totalUnread - selectedConversation.unreadCount,
            ),
            conversations: current.conversations.map((conversation) =>
              conversation.id === selectedConversation.id
                ? { ...conversation, unreadCount: 0 }
                : conversation,
            ),
          }
        : current,
    );
    if (socketRef.current?.connected) {
      socketRef.current.emit("conversation:read", {
        conversationId: selectedConversation.id,
        messageId: lastMessage.id,
      });
      return;
    }
    void getToken().then((token) =>
      fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${selectedConversation.id}/read?role=freelancer`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ lastReadMessageId: lastMessage.id }),
        },
      )
        .then(async (response) => {
          if (!response.ok) throw new Error("Messages could not be marked read.");
        })
        .catch(() => {
          if (markedReadRef.current === readKey) markedReadRef.current = null;
        }),
    );
  }, [getToken, loadedMessages, queryClient, selectedConversation, socketReady]);

  const selectConversation = (conversation: FreelancerConversation) =>
    router.push(`/messages?conversationId=${conversation.id}`);

  const sendMessage = async (file?: File) => {
    const text = draft.trim();
    if ((!text && !file) || !selected || sending || selected.activeMeeting)
      return;
    const optimisticId = `optimistic-${Date.now()}`;
    setSending(true);
    setDraft("");
    queryClient.setQueryData<{
      conversations: ApiConversation[];
      totalUnread: number;
    }>(["freelancer-conversations"], (current) =>
      current
        ? {
            ...current,
            conversations: current.conversations.map((conversation) =>
              conversation.id === selected.id
                ? {
                    ...conversation,
                    lastMessage: { body: text || null, eventType: null },
                    lastAttachmentName: file?.name ?? null,
                    lastMessageAt: new Date().toISOString(),
                  }
                : conversation,
            ),
          }
        : current,
    );
    queryClient.setQueryData<InfiniteData<MessagePage>>(
      ["conversation-messages", selected.id],
      (current) =>
        updateLatestMessages(current, (messages) => [
          ...messages,
          {
            id: optimisticId,
            senderId: userId ?? null,
            messageType: "USER",
            body: text || null,
            eventType: null,
            eventPayload: null,
            createdAt: new Date().toISOString(),
            replyToMessageId: null,
            attachments: file
              ? [
                  {
                    file_name: file.name,
                    file_url: "",
                    file_size: file.size,
                    mime_type: file.type,
                  },
                ]
              : [],
          },
        ]),
    );

    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${selected.id}/messages?role=freelancer`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            body: text || undefined,
            attachments: file
              ? [
                  {
                    fileUrl: await readFile(file),
                    fileName: file.name,
                    fileSize: file.size,
                    mimeType: file.type,
                  },
                ]
              : [],
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        ["conversation-messages", selected.id],
        (current) =>
          updateLatestMessages(current, (messages) =>
            messages.map((message) =>
              message.id === optimisticId ? result.data : message,
            ),
          ),
      );
    } catch (error) {
      queryClient.setQueryData<InfiniteData<MessagePage>>(
        ["conversation-messages", selected.id],
        (current) =>
          updateLatestMessages(current, (messages) =>
            messages.filter(({ id }) => id !== optimisticId),
          ),
      );
      setDraft(text);
      setFileError(
        error instanceof Error ? error.message : "Message could not be sent.",
      );
      void queryClient.invalidateQueries({
        queryKey: ["freelancer-conversations"],
      });
      setSending(false);
      return;
    }

    setSending(false);
    socketRef.current?.emit("typing:set", {
      conversationId: selected.id,
      isTyping: false,
    });
    setSelectedFile(null);
    setAttachmentOpen(false);
  };

  const [creatingMeeting, setCreatingMeeting] = useState(false);

  const createMeeting = async () => {
    if (!selected) return;
    if (selected.activeMeeting) {
      window.open(
        selected.activeMeeting.joinUrl,
        "_blank",
        "noopener,noreferrer",
      );
      return;
    }
    if (creatingMeeting) return;
    setCreatingMeeting(true);
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${selected.id}/meetings?role=freelancer`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      window.open(result.data.joinUrl, "_blank", "noopener,noreferrer");
      await queryClient.invalidateQueries({
        queryKey: ["freelancer-conversations"],
      });
      await queryClient.invalidateQueries({
        queryKey: ["conversation-messages", selected.id],
      });
    } catch (error) {
      setFileError(
        error instanceof Error ? error.message : "Meeting could not be created.",
      );
    } finally {
      setCreatingMeeting(false);
    }
  };

  const chooseFile = (file?: File) => {
    setSelectedFile(null);
    setFileError("");
    if (!file) return;
    const allowedTypes = [
      "application/pdf",
      "image/png",
      "image/jpeg",
      "text/plain",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];
    if (!allowedTypes.includes(file.type)) {
      setFileError("Use PDF, DOCX, PNG, JPG, or TXT files only.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setFileError("The maximum attachment size is 5 MB.");
      return;
    }
    setSelectedFile(file);
  };

  const attachFile = () => selectedFile && void sendMessage(selectedFile);

  const acceptContractOffer = async (contractId: string) => {
    if (acceptingContractId) return;
    setAcceptingContractId(contractId);
    try {
      let profile = queryClient.getQueryData<{ identityVerified?: boolean }>([
        "profile-metadata",
      ]);

      if (!profile) {
        profile = await queryClient.fetchQuery({
          queryKey: ["profile-metadata"],
          queryFn: async () => {
            const token = await getToken();
            const response = await fetch(
              `${process.env.NEXT_PUBLIC_SERVER_URI}/freelancer/profile?role=freelancer`,
              { headers: { Authorization: `Bearer ${token}` } },
            );
            const result = await response.json();
            if (!response.ok) throw new Error(result.message);
            return result.data;
          },
        });
      }

      if (!profile?.identityVerified) {
        router.push("/settings?section=verification&active=true");
        return;
      }

      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${contractId}/accept?role=freelancer`,
        {
          method: "PATCH",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["freelancer-contracts"] }),
        queryClient.invalidateQueries({
          queryKey: ["freelancer-conversations"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["conversation-messages", conversationId],
        }),
      ]);
    } finally {
      setAcceptingContractId(null);
    }
  };

  return (
    <div className="min-w-0">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[.14em] text-[#e66d31] uppercase">
            Client communication
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
            Messages
          </h1>
        </div>
        <p className="text-xs text-[#8a8682]">
          {conversations.reduce((sum, item) => sum + item.unread, 0)} unread
          messages
        </p>
      </div>

      <div className="mt-7 grid h-[calc(100svh-13rem)] min-h-120 max-h-180 overflow-hidden rounded-lg border border-border bg-card lg:grid-cols-[340px_minmax(0,1fr)]">
        <section className="flex min-h-0 flex-col border-b border-border lg:border-r lg:border-b-0">
          <header className="shrink-0 border-b border-border px-4 py-3">
            <h2 className="font-semibold text-base">Project threads</h2>
            <p className="text-muted-foreground text-xs">
              Proposals, meetings, contracts, and payments
            </p>
            <label className="mt-3 flex h-9 items-center gap-2 rounded-md border border-input px-3 focus-within:ring-2 focus-within:ring-ring">
              <Search aria-hidden="true" className="size-4 text-muted-foreground" />
              <span className="sr-only">Search project threads</span>
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search project threads"
                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              />
            </label>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {filtered.map((conversation) => (
              <button
                key={conversation.id}
                type="button"
                onClick={() => selectConversation(conversation)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 text-left transition-colors ${
                  conversationId === conversation.id
                    ? "bg-accent"
                    : "hover:bg-accent/60"
                }`}
              >
                <span className="relative shrink-0">
                  <ChatAvatar
                    person={{
                      name: conversation.person,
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
                    <span className="truncate font-semibold text-sm">
                      {conversation.person}
                    </span>
                    <span className="shrink-0 text-muted-foreground text-xs">
                      {conversation.time}
                    </span>
                  </span>
                  <span className="block truncate text-muted-foreground text-xs">
                    {conversation.accountType} · {conversation.context}
                  </span>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm">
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
            ))}
            {!filtered.length && (
              <p className="p-8 text-center text-muted-foreground text-xs">
                No project threads found.
              </p>
            )}
          </div>
        </section>

        {selected ? (
          <MessageConversation
            className="rounded-none border-0"
            participant={{
              name: selected.person,
              avatarUrl: selected.avatarUrl,
              initials: selected.initials,
            }}
            subtitle={
              typingUser?.conversationId === selected.id ? (
                "Typing…"
              ) : (
                <>
                  <StatusBadge
                    status={selected.online ? "online" : "offline"}
                  />{" "}
                  {selected.accountType} ·{" "}
                  {selected.online ? "online" : "offline"}
                </>
              )
            }
            headerActions={
              <Button
                className={
                  selected.activeMeeting
                    ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"
                    : "border-muted-foreground/30"
                }
                disabled={creatingMeeting}
                onClick={createMeeting}
                size="sm"
                type="button"
                variant="outline"
              >
                <Video aria-hidden="true" className="size-4" />
                <span className="hidden sm:inline">
                  {creatingMeeting
                    ? "Starting…"
                    : selected.activeMeeting
                      ? "Join meeting"
                      : "Create meeting"}
                </span>
              </Button>
            }
            menuActions={[
              {
                label: selected.contextLabel,
                icon: ExternalLink,
                onSelect: () => router.push(selected.contextHref),
              },
            ]}
            banner={
              <>
                {selected.activeMeeting && (
                  <div className="flex shrink-0 items-center gap-2 border-b border-border bg-accent px-4 py-2 text-xs font-medium text-accent-foreground">
                    <Video aria-hidden="true" className="size-3.5" />
                    Meeting in progress — chat is paused until it ends.
                  </div>
                )}
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2 text-xs">
                  <span className="truncate text-muted-foreground">
                    {selected.context}
                  </span>
                  <Link
                    href={selected.contextHref}
                    className="shrink-0 font-medium text-foreground underline-offset-4 hover:underline"
                  >
                    {selected.contextLabel}
                  </Link>
                </div>
              </>
            }
            viewportRef={messagesContainerRef}
            onViewportWheel={() => {
              userScrolledMessagesRef.current = true;
            }}
            onViewportTouchStart={() => {
              userScrolledMessagesRef.current = true;
            }}
            onViewportScroll={(event) => {
              if (
                userScrolledMessagesRef.current &&
                event.currentTarget.scrollTop <= 40
              )
                void loadOlderMessages();
            }}
            footer={
              <ChatComposer
                value={draft}
                onChange={(value) => {
                  setDraft(value);
                  socketRef.current?.emit("typing:set", {
                    conversationId: selected.id,
                    isTyping: Boolean(value.trim()),
                  });
                }}
                onBlur={() =>
                  socketRef.current?.emit("typing:set", {
                    conversationId: selected.id,
                    isTyping: false,
                  })
                }
                onSubmit={() => void sendMessage()}
                onAttach={() => setAttachmentOpen(true)}
                disabled={Boolean(selected.activeMeeting)}
                sending={sending}
                placeholder={
                  selected.activeMeeting
                    ? "Chat is paused during the meeting…"
                    : "Reply in this project thread…"
                }
              />
            }
          >
            {isFetchingNextPage && <ChatSpinner />}
            {!messagesLoading &&
              !hasNextPage &&
              selected.messages.length > 0 && (
                <ChatDivider label="Project activity" />
              )}
            {selected.messages.map((message) => (
              <TransactionMessage
                key={message.id}
                message={message}
                messages={selected.messages}
                me={me}
                other={{
                  name: selected.person,
                  avatarUrl: selected.avatarUrl,
                  initials: selected.initials,
                }}
                onAcceptOffer={(contractId) =>
                  void acceptContractOffer(contractId)
                }
                accepting={
                  message.kind === "contract" &&
                  acceptingContractId === message.contractId
                }
              />
            ))}
            {messagesLoading && <ChatSpinner large />}
            {!messagesLoading && !selected.messages.length && (
              <p className="py-12 text-center text-xs text-muted-foreground">
                This project thread is ready. Send the first message.
              </p>
            )}
            <div ref={messagesEndRef} />
          </MessageConversation>
        ) : (
          <section className="flex min-h-0 items-center justify-center p-8 text-center">
            <div>
              <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-lg bg-muted text-foreground">
                <Icon icon="solar:chat-round-dots-linear" width="30" />
              </span>
              <h2 className="mt-5 font-semibold">
                {inboxLoading
                  ? "Loading conversation..."
                  : "Conversation does not exist"}
              </h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">
                {inboxLoading
                  ? "Please wait while the conversation is loaded."
                  : "The conversation ID is missing or you do not have access to it."}
              </p>
            </div>
          </section>
        )}
      </div>
      {attachmentOpen && (
        <AttachmentModal
          file={selectedFile}
          error={fileError}
          uploading={sending}
          onChoose={chooseFile}
          onClose={() => {
            setAttachmentOpen(false);
            setSelectedFile(null);
            setFileError("");
          }}
          onAttach={attachFile}
        />
      )}
    </div>
  );
}

function AttachmentModal({
  file,
  error,
  uploading,
  onChoose,
  onClose,
  onAttach,
}: {
  file: File | null;
  error: string;
  uploading: boolean;
  onChoose: (file?: File) => void;
  onClose: () => void;
  onAttach: () => void;
}) {
  return (
    <div className="fixed inset-0 z-90 grid place-items-center bg-black/50 p-5 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-lg bg-card p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-muted text-foreground">
            <Icon icon="solar:paperclip-linear" width="23" />
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close attachment modal"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-border"
          >
            <Icon icon="solar:close-circle-linear" width="19" />
          </button>
        </div>
        <h2 className="mt-4 text-xl font-semibold">Add an attachment</h2>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          Review the file before sharing it in this project thread.
        </p>
        <label className="mt-5 flex cursor-pointer flex-col items-center rounded-lg border border-dashed border-border bg-muted px-5 py-8 text-center">
          <Icon
            icon="solar:upload-minimalistic-linear"
            width="25"
            className="text-foreground"
          />
          <span className="mt-2 text-sm font-semibold">Choose a file</span>
          <span className="mt-1 text-xs text-muted-foreground">
            PDF, DOCX, PNG, JPG, or TXT · Maximum 5 MB
          </span>
          <input
            type="file"
            accept=".pdf,.docx,.png,.jpg,.jpeg,.txt"
            className="sr-only"
            onChange={(event) => onChoose(event.target.files?.[0])}
          />
        </label>
        {file && (
          <div className="mt-4 flex items-center gap-3 rounded-md bg-muted p-3">
            <Icon icon="solar:file-text-linear" width="21" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{file.name}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {(file.size / 1024 / 1024).toFixed(1)} MB
              </p>
            </div>
            <Icon
              icon="solar:check-circle-bold"
              width="19"
              className="text-foreground"
            />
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
            className="h-10 rounded-md border border-border px-4 text-sm font-semibold"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onAttach}
            disabled={!file || uploading}
            className="h-10 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-35"
          >
            {uploading ? "Uploading…" : "Attach file"}
          </button>
        </div>
      </div>
    </div>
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
  message: FreelancerMessage;
  messages: FreelancerMessage[];
  me: ChatPerson;
  other: ChatPerson;
  onAcceptOffer: (contractId: string) => void;
  accepting: boolean;
}) {
  if (message.kind === "text") {
    const isMe = message.sender === "talent";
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
            <p className="text-xs font-semibold opacity-70">
              Replying to proposal
            </p>
            <p className="truncate text-xs opacity-80">
              {repliedMessage.kind === "proposal"
                ? repliedMessage.title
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
              <span className="block text-xs opacity-60">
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

  if (message.kind === "payment") {
    return (
      <ChatEvent>
        <div className="flex w-full max-w-xl items-center gap-3 rounded-lg border border-border bg-accent px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-card">
            <ShieldCheck aria-hidden="true" className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold">
              Payment {message.status.toLowerCase()}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {message.title}
            </p>
          </div>
          <strong className="text-sm">
            R{message.amount.toLocaleString()}
          </strong>
        </div>
      </ChatEvent>
    );
  }

  const eventStyle = {
    proposal: {
      icon: "solar:document-text-linear",
      eyebrow: "Proposal received",
      tone: "bg-muted text-foreground",
    },
    meeting: {
      icon: "solar:videocamera-record-linear",
      eyebrow: "Project meeting",
      tone: "bg-muted text-muted-foreground",
    },
    contract: {
      icon: "solar:case-round-linear",
      eyebrow: "Contract offer",
      tone: "bg-muted text-muted-foreground",
    },
    contract_completed: {
      icon: "solar:check-circle-bold",
      eyebrow: "Contract completed",
      tone: "bg-muted text-foreground",
    },
    milestone: {
      icon: "solar:flag-linear",
      eyebrow: "Milestone update",
      tone: "bg-muted text-muted-foreground",
    },
  }[message.kind];

  return (
    <article
      className={`my-4 w-full rounded-lg border border-border bg-card p-4 ${
        message.sender === "talent" ? "ml-auto" : "mr-auto"
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${eventStyle.tone}`}
        >
          <Icon icon={eventStyle.icon} width="20" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-muted-foreground">
              {eventStyle.eyebrow}
            </p>
            <span className="text-xs text-muted-foreground">{message.time}</span>
          </div>
          <h3 className="mt-2 text-sm font-semibold">{message.title}</h3>

          {message.kind === "proposal" && (
            <>
              <p className="mt-3 text-xs leading-5 text-muted-foreground">
                {message.summary}
              </p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {message.skills.slice(0, 4).map((skill) => (
                  <span
                    key={skill}
                    className="rounded-lg bg-muted px-2.5 py-1.5 text-xs"
                  >
                    {skill}
                  </span>
                ))}
              </div>
              <EventFooter
                detail={`R${message.bid.toLocaleString()} · ${message.duration}`}
                href={message.href}
                action="View proposal"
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
                external
              />
            ))}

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
                    icon="solar:check-circle-bold"
                    width="18"
                    className="text-foreground"
                  />
                  The contract “{message.title}” was completed.
                </p>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  This contract has been completed. Feedback has been recorded and all remaining payments have been settled.
                </p>
              </div>
              <EventFooter
                detail="Contract completed"
                href={message.href}
                action="View contract"
              />
            </>
          )}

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
                    icon={
                      message.status === "Added"
                        ? "solar:add-circle-linear"
                        : message.status === "Approved"
                        ? "solar:check-circle-bold"
                        : message.status === "Funded"
                          ? "solar:shield-check-bold"
                        : message.status === "Changes requested"
                          ? "solar:restart-circle-linear"
                          : "solar:upload-minimalistic-linear"
                    }
                    width="18"
                    className={
                      message.status === "Approved" || message.status === "Funded"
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
                {(message.status === "Submitted" || message.status === "Funded") && message.note && (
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
                    <Icon icon="solar:arrow-right-up-linear" width="12" />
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
  external = false,
}: {
  detail: string;
  href: string;
  action: string;
  external?: boolean;
}) {
  return (
    <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
      <span className="truncate text-xs font-medium text-muted-foreground">
        {detail}
      </span>
      <a
        href={href}
        target={external ? "_blank" : undefined}
        rel={external ? "noreferrer" : undefined}
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground"
      >
        {action}
        <Icon icon="solar:arrow-right-up-linear" width="12" />
      </a>
    </div>
  );
}
