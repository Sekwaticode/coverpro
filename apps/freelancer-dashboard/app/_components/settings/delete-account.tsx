"use client";

// Same file in the client and freelancer dashboards (keep in sync).
import { useAuth, useClerk } from "@clerk/nextjs";
import { useState } from "react";

export function DeleteAccount({ role }: { role: "client" | "freelancer" }) {
  const { getToken } = useAuth();
  const { signOut } = useClerk();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/account/delete?role=${role}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ confirm }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      const home = process.env.NEXT_PUBLIC_LANDING_PAGE ?? "/";
      // The sign-in no longer exists, so signing out can fail; leave either way.
      await signOut({ redirectUrl: home }).catch(() => undefined);
      window.location.assign(home);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Your account could not be deleted.");
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#e8cfcb] bg-white p-5 sm:p-6">
      <h2 className="text-lg font-semibold">Delete account</h2>
      <p className="mt-1.5 text-sm leading-6 text-[#6f6975]">
        Removes your profile, personal details and sign-in for good, and cancels unpaid bookings.
        Records of contracts and payments are kept for as long as the law requires. You can&apos;t
        delete your account while a contract or escrow payment is in progress.
      </p>
      {open ? (
        <div className="mt-4 grid max-w-sm gap-3">
          <label className="text-xs font-semibold">
            Type DELETE to confirm
            <input
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              autoComplete="off"
              className="mt-2 h-11 w-full rounded-xl border border-black/10 px-3 text-sm font-normal outline-none focus:border-[#a65050]"
            />
          </label>
          {error && (
            <p className="text-xs text-[#a65050]" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => setOpen(false)}
              className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold disabled:opacity-50"
            >
              Keep my account
            </button>
            <button
              type="button"
              disabled={busy || confirm !== "DELETE"}
              onClick={() => void remove()}
              className="h-10 cursor-pointer rounded-full bg-[#a65050] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
            >
              {busy ? "Deleting…" : "Delete for good"}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="mt-4 h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold text-[#a65050] hover:bg-[#fff0ee]"
        >
          Delete my account
        </button>
      )}
    </section>
  );
}
