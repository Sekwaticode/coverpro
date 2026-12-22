"use client";

import { FileLinks, type StoredFile } from "../contracts/file-picker";
import { Icon } from "@iconify/react";
import { useAuth, useUser } from "@clerk/nextjs";
import {
  ArrowLeft,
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
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { playIncomingMessageSound } from "../../hooks/message-sound";
import { markConversationLocallyRead } from "../../hooks/use-unread-messages";
import {
  type ClientConversation,
  type ClientMessage,
} from "../data/client-data";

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
        auth: { token, role: "client" },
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
            queryKey: ["client-conversations"],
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
    queryKey: ["client-conversations"],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations?role=client`,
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
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${conversationId}/messages?role=client${cursor}`,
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

  const conversations: ClientConversation[] = useMemo(
    () =>
      (inbox?.conversations ?? []).map((conversation) => {
        const person = conversation.participants.find(
          ({ accountId }) => accountId !== userId,
        );
        return {
          id: conversation.id,
          person: person?.name ?? "Pro",
          avatarUrl: person?.avatarUrl,
          initials: (person?.name ?? "Pro")
            .split(" ")
            .map((part) => part[0])
            .join("")
            .slice(0, 2),
          accountType:
            person?.participantType === "AGENCY" ? "Agency" : "Freelancer",
          context: conversation.jobTitle ?? "Direct conversation",
          contextHref:
            conversation.contractStatus === "ACTIVE" && conversation.contractId
              ? `/contracts?contractId=${conversation.contractId}`
              : "/bookings",
          contextLabel:
            conversation.contractStatus === "ACTIVE"
              ? "View contract details"
              : "View bookings",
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
            ? formatDistanceToNow(new Date(conversation.lastMessageAt), {
                addSuffix: true,
              })
            : "New",
          messages: [],
          activeMeeting: conversation.activeMeeting,
        };
      }),
    [conversationId, inbox, onlineUsers, userId],
  );

  const selectedBase = conversations.find(({ id }) => id === conversationId);
  const activeContractIds = new Set<string>();
  const completedContractIds = new Set<string>();
  const endedMeetingIds = new Set<string>();
  const activeMilestoneSubmissions = new Map<string, string>();
  const milestoneSubmissionStatuses = new Map<
    string,
    "Submitted" | "Approved" | "Changes requested"
  >();
  loadedMessages.forEach((message) => {
    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "MILESTONE_SUBMITTED"
    ) {
      const milestoneId = (
        message.eventPayload as { milestoneId?: string } | null
      )?.milestoneId;
      if (milestoneId) {
        activeMilestoneSubmissions.set(milestoneId, message.id);
        milestoneSubmissionStatuses.set(message.id, "Submitted");
      }
    }
    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "CONTRACT_ACCEPTED"
    ) {
      const contractId = (
        message.eventPayload as { contractId?: string } | null
      )?.contractId;
      if (contractId) activeContractIds.add(contractId);
    }
    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "CONTRACT_COMPLETED"
    ) {
      const contractId = (
        message.eventPayload as { contractId?: string } | null
      )?.contractId;
      if (contractId) {
        completedContractIds.add(contractId);
        activeContractIds.delete(contractId);
      }
    }
    if (
      message.messageType === "SYSTEM_EVENT" &&
      message.eventType === "MEETING_ENDED"
    ) {
      const meetingId = (
        message.eventPayload as { meetingId?: string } | null
      )?.meetingId;
      if (meetingId) endedMeetingIds.add(meetingId);
    }
    if (
      (message.eventType === "MILESTONE_APPROVED" ||
        message.eventType === "MILESTONE_CHANGES_REQUESTED")
    ) {
      const milestoneId = (
        message.eventPayload as { milestoneId?: string } | null
      )?.milestoneId;
      if (milestoneId) {
        const submissionId = activeMilestoneSubmissions.get(milestoneId);
        if (submissionId) {
          milestoneSubmissionStatuses.set(
            submissionId,
            message.eventType === "MILESTONE_APPROVED"
              ? "Approved"
              : "Changes requested",
          );
        }
      }
    }
  });
  const selectedMessages: ClientMessage[] = loadedMessages
    .filter(
      (message) =>
        !(
          message.messageType === "SYSTEM_EVENT" &&
          (message.eventType === "CONTRACT_ACCEPTED" ||
            message.eventType === "MILESTONE_APPROVED" ||
            message.eventType === "MILESTONE_CHANGES_REQUESTED")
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
          time: formatDistanceToNow(new Date(message.createdAt), {
            addSuffix: true,
          }),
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
          sender: "client",
          title: payload?.title ?? "Contract offer",
          amount: Number(payload?.firstMilestone?.amount ?? 0),
          status: completedContractIds.has(contractId)
            ? "Completed"
            : activeContractIds.has(contractId)
              ? "Active"
              : "Awaiting acceptance",
          href: payload?.contractId
            ? `/contracts?contractId=${payload.contractId}`
            : "/contracts",
          time: formatDistanceToNow(new Date(message.createdAt), {
            addSuffix: true,
          }),
        };
      }

      if (
        message.messageType === "SYSTEM_EVENT" &&
        (message.eventType === "MILESTONE_SUBMITTED" ||
          message.eventType === "MILESTONE_FUNDED" ||
          message.eventType === "MILESTONE_ADDED")
      ) {
        const payload = message.eventPayload as {
          contractId?: string;
          milestoneId?: string;
          milestoneTitle?: string;
          amount?: number;
          submissionMessage?: string;
          submissionDeliveryLink?: string | null;
          submissionFiles?: StoredFile[];
          requirements?: string | null;
          dueDate?: string;
        } | null;
        return {
          id: message.id,
          kind: "milestone",
          sender:
            message.eventType === "MILESTONE_SUBMITTED" ? "talent" : "client",
          title: payload?.milestoneTitle ?? "Milestone submitted",
          amount: Number(payload?.amount ?? 0),
          status:
            message.eventType === "MILESTONE_ADDED"
              ? "Added"
              : message.eventType === "MILESTONE_FUNDED"
                ? "Funded"
                : (milestoneSubmissionStatuses.get(message.id) ?? "Submitted"),
          href: payload?.contractId
            ? `/contracts?contractId=${payload.contractId}`
            : "/contracts",
          time: formatDistanceToNow(new Date(message.createdAt), {
            addSuffix: true,
          }),
          contractId: payload?.contractId,
          milestoneId: payload?.milestoneId,
          submissionMessage:
            payload?.submissionMessage ?? payload?.requirements ?? undefined,
          submissionDeliveryLink: payload?.submissionDeliveryLink ?? undefined,
          submissionFiles: payload?.submissionFiles,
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
          sender: message.senderId === userId ? "client" : "talent",
          title: "Video meeting",
          startsAt: `Started ${formatDistanceToNow(new Date(message.createdAt), { addSuffix: true })}`,
          meetUrl: payload?.joinUrl ?? "",
          ended: payload?.meetingId
            ? endedMeetingIds.has(payload.meetingId)
            : false,
          time: formatDistanceToNow(new Date(message.createdAt), {
            addSuffix: true,
          }),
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
          time: formatDistanceToNow(new Date(message.createdAt), {
            addSuffix: true,
          }),
        };
      }

      return {
        id: message.id,
        kind: "text",
        sender: message.senderId === userId ? "client" : "talent",
        text: message.body ?? "Shared an attachment.",
        time: formatDistanceToNow(new Date(message.createdAt), {
          addSuffix: true,
        }),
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
    }>(["client-conversations"], (current) =>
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
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${selectedConversation.id}/read?role=client`,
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
          if (!response.ok)
            throw new Error("Messages could not be marked read.");
        })
        .catch(() => {
          if (markedReadRef.current === readKey) markedReadRef.current = null;
        }),
    );
  }, [
    getToken,
    loadedMessages,
    queryClient,
    selectedConversation,
    socketReady,
  ]);

  const selectConversation = (conversation: ClientConversation) =>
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
    }>(["client-conversations"], (current) =>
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
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${selected.id}/messages?role=client`,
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
        queryKey: ["client-conversations"],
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

  const reviewMilestone = async (
    message: Extract<ClientMessage, { kind: "milestone" }>,
    action: "APPROVE" | "REQUEST_CHANGES",
    feedback?: string,
  ) => {
    if (!message.contractId || !message.milestoneId) return;
    const token = await getToken();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${message.contractId}/milestones/${message.milestoneId}/review?role=client`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action, feedback }),
      },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ["conversation-messages", conversationId],
      }),
      queryClient.invalidateQueries({ queryKey: ["client-contracts"] }),
    ]);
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
        `${process.env.NEXT_PUBLIC_SERVER_URI}/conversations/${selected.id}/meetings?role=client`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      window.open(result.data.joinUrl, "_blank", "noopener,noreferrer");
      await queryClient.invalidateQueries({
        queryKey: ["client-conversations"],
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

  return (
    <>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs tracking-[0.08em] text-[#b8401a] font-mono uppercase">
            Project communication
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">
            Messages
          </h1>
        </div>
        <p className="text-xs text-[#6f6975]">
          {conversations.reduce((sum, item) => sum + item.unread, 0)} unread
          messages
        </p>
      </div>

      {/* One column on phones, so a long word or file name can't widen it past the screen. */}
      <div className="mt-7 grid h-[calc(100svh-13rem)] min-h-120 max-h-180 overflow-hidden rounded-lg border border-border bg-card grid-cols-[minmax(0,1fr)] lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Phones show the list or the open thread, not both. */}
        <section
          className={`${conversationId ? "hidden lg:flex" : "flex"} min-h-0 flex-col lg:border-r`}
        >
          <header className="shrink-0 border-b border-border px-4 py-3">
            <h2 className="font-semibold text-base">Project threads</h2>
            <p className="text-muted-foreground text-xs">
              Bookings, meetings, contracts, and payments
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
                    <span className="min-w-0 truncate font-semibold text-sm">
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
                    <span className="min-w-0 truncate text-sm">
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
            className="min-w-0 rounded-none border-0"
            leading={
              <Button
                aria-label="Back to project threads"
                className="size-9 lg:hidden"
                onClick={() => router.push("/messages")}
                size="icon"
                type="button"
                variant="ghost"
              >
                <ArrowLeft aria-hidden="true" className="size-4" />
              </Button>
            }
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
                onReviewMilestone={reviewMilestone}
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
          <section
            className={`${conversationId ? "flex" : "hidden lg:flex"} min-h-0 items-center justify-center p-8 text-center`}
          >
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
    </>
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
      <div className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-lg bg-card p-6 shadow-2xl">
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
  onReviewMilestone,
}: {
  message: ClientMessage;
  messages: ClientMessage[];
  me: ChatPerson;
  other: ChatPerson;
  onReviewMilestone: (
    message: Extract<ClientMessage, { kind: "milestone" }>,
    action: "APPROVE" | "REQUEST_CHANGES",
    feedback?: string,
  ) => Promise<void>;
}) {
  const [reviewing, setReviewing] = useState<
    "APPROVE" | "REQUEST_CHANGES" | null
  >(null);
  const [reviewDialog, setReviewDialog] = useState<
    "APPROVE" | "REQUEST_CHANGES" | null
  >(null);
  const [modificationMessage, setModificationMessage] = useState("");
  const [reviewError, setReviewError] = useState("");
  useEffect(() => {
    if (!reviewDialog) return;
    const previousHtmlOverflow = document.documentElement.style.overflow;
    const previousOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = "hidden";
    document.body.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = previousHtmlOverflow;
      document.body.style.overflow = previousOverflow;
    };
  }, [reviewDialog]);
  if (message.kind === "text") {
    const isMe = message.sender === "client";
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
              Replying to
            </p>
            <p className="truncate text-xs opacity-80">
              {repliedMessage.kind === "text" ? repliedMessage.text : "Previous message"}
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
    <>
    <article
      className={`my-4 w-full rounded-lg border border-border bg-card p-4 ${
        message.sender === "client" ? "ml-auto" : "mr-auto"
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
              <div
                className={`mt-4 flex items-center justify-between gap-3 rounded-md px-3 py-3 text-xs font-semibold ${
                  message.status === "Completed"
                    ? "bg-muted text-foreground"
                    : message.status === "Active"
                      ? "bg-muted text-foreground"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon
                    icon={
                      message.status === "Completed" || message.status === "Active"
                        ? "solar:check-circle-bold"
                        : "solar:clock-circle-linear"
                    }
                    width="17"
                  />
                  {message.status === "Completed"
                    ? "Contract completed"
                    : message.status === "Active"
                      ? "Offer accepted · Contract is now active"
                      : "This earlier offer can no longer be accepted"}
                </span>
                {(message.status === "Active" || message.status === "Completed") && (
                  <Link href={message.href} className="shrink-0 underline">
                    View contract
                  </Link>
                )}
              </div>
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
              <div className="mt-3 rounded-md bg-muted p-4">
                <p className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Icon
                    icon={
                      message.status === "Added"
                        ? "solar:add-circle-linear"
                        : message.status === "Funded"
                          ? "solar:shield-check-bold"
                          : "solar:upload-minimalistic-linear"
                    }
                    width="16"
                  />
                  {message.status === "Added"
                    ? "New milestone added"
                    : message.status === "Funded"
                      ? "Milestone funded and activated"
                      : "Work submitted for review"}
                </p>
                {message.submissionMessage && (
                  <p className="mt-2 text-xs leading-5 text-muted-foreground">
                    {message.submissionMessage}
                  </p>
                )}
                <FileLinks files={message.submissionFiles} />
                {message.submissionDeliveryLink && (
                  <a
                    href={message.submissionDeliveryLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-foreground underline"
                  >
                    Open deliverable
                    <Icon icon="solar:arrow-right-up-linear" width="12" />
                  </a>
                )}
                {message.status === "Added" && message.dueDate && (
                  <p className="mt-2 text-xs text-muted-foreground">
                    Due {message.dueDate}
                  </p>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                <span className="text-xs font-semibold text-muted-foreground">
                  R{message.amount.toLocaleString()} · {message.status}
                </span>
                {message.status === "Submitted" && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={Boolean(reviewing)}
                      onClick={() => setReviewDialog("REQUEST_CHANGES")}
                      className="h-9 rounded-full border border-border px-3 text-xs font-semibold disabled:opacity-50"
                    >
                      {reviewing === "REQUEST_CHANGES"
                        ? "Requesting…"
                        : "Request modification"}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(reviewing)}
                      onClick={() => setReviewDialog("APPROVE")}
                      className="h-9 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"
                    >
                      {reviewing === "APPROVE" ? "Accepting…" : "Accept work"}
                    </button>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </article>
    {reviewDialog && message.kind === "milestone" && (
      <div
        className="fixed inset-0 z-60 flex items-center justify-center bg-black/35 p-4"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget && !reviewing)
            setReviewDialog(null);
        }}
      >
        <div className="relative max-h-[calc(100svh-2.5rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-lg bg-card p-6 shadow-2xl">
          <h3 className="text-lg font-semibold">
            {reviewDialog === "APPROVE"
              ? "Accept submitted work?"
              : "Request modifications"}
          </h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {reviewDialog === "APPROVE"
              ? "Confirming approves this milestone. TradeSafe releases the escrowed amount to the pro within 1 day."
              : "Tell the pro exactly what needs to be changed."}
          </p>
          {reviewDialog === "REQUEST_CHANGES" && (
            <textarea
              autoFocus
              value={modificationMessage}
              onChange={(event) => setModificationMessage(event.target.value)}
              placeholder="Describe the required modifications..."
              className="mt-4 min-h-32 w-full resize-none rounded-md border border-border p-3 text-sm outline-none focus:border-border"
            />
          )}
          {reviewError && (
            <p className="mt-4 rounded-md bg-muted px-4 py-3 text-xs font-medium text-muted-foreground" role="alert">
              {reviewError}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              disabled={Boolean(reviewing)}
              onClick={() => {
                setReviewDialog(null);
                setReviewError("");
              }}
              className="h-10 rounded-md border border-border px-4 text-xs font-semibold disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                Boolean(reviewing) ||
                (reviewDialog === "REQUEST_CHANGES" &&
                  !modificationMessage.trim())
              }
              onClick={() => {
                const action = reviewDialog;
                setReviewError("");
                setReviewing(action);
                void onReviewMilestone(
                  message,
                  action,
                  action === "REQUEST_CHANGES"
                    ? modificationMessage.trim()
                    : undefined,
                )
                  .then(() => {
                    setReviewDialog(null);
                    setModificationMessage("");
                  })
                  .catch((error: unknown) =>
                    setReviewError(
                      error instanceof Error ? error.message : "Something went wrong. Please try again.",
                    ),
                  )
                  .finally(() => setReviewing(null));
              }}
              className="h-10 rounded-md bg-primary px-4 text-xs font-semibold text-primary-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {reviewing
                ? "Processing…"
                : reviewDialog === "APPROVE"
                  ? "Accept and release funds"
                  : "Send request"}
            </button>
          </div>
        </div>
      </div>
    )}
    </>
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
        className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full bg-primary px-3 text-xs font-semibold text-primary-foreground"
      >
        {action}
        <Icon icon="solar:arrow-right-up-linear" width="12" />
      </a>
    </div>
  );
}
