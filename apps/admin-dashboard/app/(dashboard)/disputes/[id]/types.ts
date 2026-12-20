export type CaseFile = {
  fileId: string;
  fileUrl: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
};

export const ROLE = { CLIENT: "Client", PRO: "Pro", ADMIN: "CoverPro" } as const;

type Person = { name: string; email: string | null };

/** GET /admin/disputes/:id */
export type DisputeCase = {
  dispute: {
    id: string;
    kind: "DISPUTE" | "REFUND";
    status: "OPEN" | "RESOLVED" | "WITHDRAWN";
    openedByRole: "CLIENT" | "PRO";
    reason: string;
    resolution: string | null;
    tradesafeDisputed: boolean;
    createdAt: string;
    resolvedAt: string | null;
  };
  contract: {
    id: string;
    title: string;
    status: string;
    totalAmount: number;
    startedAt: string | null;
    createdAt: string;
    tradesafeTransactionId: string | null;
    tradesafeState: string | null;
  };
  client: Person;
  pro: Person & { type: "Agency" | "Freelancer" };
  payments: { funded: number; released: number; inEscrow: number };
  milestones: {
    id: string;
    title: string;
    amount: number;
    dueDate: string;
    status: "PENDING" | "ACTIVE" | "COMPLETED" | "CANCELLED";
    fundedAt: string | null;
    approvedAt: string | null;
    tradesafeState: string | null;
    proReceives: number | null;
    work: {
      id: string;
      type: "SUBMITTED" | "CHANGES_REQUESTED";
      createdAt: string;
      message: string | null;
      deliveryLink: string | null;
      files: CaseFile[];
    }[];
  }[];
  agreement:
    | {
        type: "BOOKING";
        price: number;
        milestones: { title: string; amount: number; days: number }[];
        clientNote: string | null;
        preferredStart: string | null;
        requestedAt: string;
        acceptedAt: string | null;
        listing: {
          title: string;
          description: string;
          deliveryDays: number;
          editedSinceBooking: boolean;
        } | null;
      }
    | {
        type: "JOB";
        coverLetter: string;
        bidAmount: number;
        duration: string;
        jobTitle: string;
        jobDescription: string;
      }
    | null;
  /** TradeSafe's refund fee, when someone other than CoverPro pays it. */
  refundFee: { payer: "CLIENT" | "PRO"; amount: number; waivedAt: string | null } | null;
  cancellationRequests: {
    id: string;
    reason: string;
    status: string;
    responseNote: string | null;
    createdAt: string;
  }[];
  entries: {
    id: string;
    kind: "STATEMENT" | "REQUEST" | "NOTE";
    authorRole: "CLIENT" | "PRO" | "ADMIN";
    adminName: string | null;
    requestedFrom: "CLIENT" | "PRO" | "BOTH" | null;
    body: string;
    files: CaseFile[];
    createdAt: string;
  }[];
  otherDisputes: {
    id: string;
    kind: string;
    status: string;
    reason: string;
    resolution: string | null;
    createdAt: string;
  }[];
};

/** GET /admin/disputes/:id/messages */
export type ChatPage = {
  messages: {
    id: string;
    senderRole: "CLIENT" | "PRO" | "SYSTEM";
    isEvent: boolean;
    eventType: string | null;
    body: string | null;
    createdAt: string;
    files: CaseFile[];
  }[];
  nextCursor: string | null;
};
