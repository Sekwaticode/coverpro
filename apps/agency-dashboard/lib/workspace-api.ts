"use client";

import { useAuth } from "@clerk/nextjs";
import { useCallback } from "react";

/** Calls the API as the signed-in user. */
export function useWorkspaceApi() {
  const { getToken, isSignedIn } = useAuth();
  const request = useCallback(
    async <T,>(path: string, init?: { method: string; body?: unknown }): Promise<T> => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}${path}${path.includes("?") ? "&" : "?"}role=freelancer&scope=agency`,
        {
          method: init?.method ?? "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            ...(init?.body ? { "Content-Type": "application/json" } : {}),
          },
          body: init?.body ? JSON.stringify(init.body) : undefined,
          cache: "no-store",
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Something went wrong.");
      return result.data as T;
    },
    [getToken],
  );
  return { request, ready: Boolean(isSignedIn) };
}
