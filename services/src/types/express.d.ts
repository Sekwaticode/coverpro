declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        sessionId?: string;
        role: "client" | "freelancer";
        accountExists: boolean;
        isOnboarded: boolean;
      };
      admin?: { id: string; email: string; name: string };
      availableConnects?: number;
    }
  }
}

export {};
