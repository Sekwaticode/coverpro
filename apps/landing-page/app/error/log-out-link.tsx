"use client";

import { useAuth, useClerk } from "@clerk/nextjs";

/** Lets someone stuck with the wrong session start over. */
export function LogOutLink() {
  const { isSignedIn } = useAuth();
  const { signOut } = useClerk();
  if (!isSignedIn) return null;
  return (
    <button
      type="button"
      onClick={() => void signOut({ redirectUrl: "/login" })}
      className="mt-4 cursor-pointer text-sm font-semibold text-[#ce5619] hover:underline"
    >
      Log out and use another account
    </button>
  );
}
