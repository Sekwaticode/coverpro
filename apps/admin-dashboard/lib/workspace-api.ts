"use client";

import { useCallback } from "react";

/** Calls the API through /api/workspace, which adds the admin session server-side. */
export function useWorkspaceApi() {
  const request = useCallback(
    async <T,>(path: string, init?: { method: string; body?: unknown }): Promise<T> => {
      const response = await fetch(`/api${path}`, {
        method: init?.method ?? "GET",
        headers: init?.body ? { "Content-Type": "application/json" } : undefined,
        body: init?.body ? JSON.stringify(init.body) : undefined,
        cache: "no-store",
      });
      // An expired session is redirected to the login page.
      if (response.redirected) {
        window.location.href = "/login";
        throw new Error("Your session has expired.");
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Something went wrong.");
      return result.data as T;
    },
    [],
  );
  return { request, ready: true };
}
