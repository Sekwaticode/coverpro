"use client";

// Same file in the client, freelancer and agency dashboards (keep in sync).
import { useAuth } from "@clerk/nextjs";
import { useState } from "react";

/** Sends a message to CoverPro's support team; the reply comes by email. */
export function SupportForm({ role }: { role: "client" | "freelancer" }) {
  const { getToken } = useAuth();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ error: boolean; text: string } | null>(null);

  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/account/support?role=${role}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({ subject, message }),
        },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setSubject("");
      setMessage("");
      setStatus({ error: false, text: "Sent. We'll reply by email." });
    } catch (err) {
      setStatus({
        error: true,
        text: err instanceof Error ? err.message : "Your message could not be sent.",
      });
    } finally {
      setBusy(false);
    }
  };

  const field =
    "mt-1 w-full rounded-xl border border-white/20 bg-white px-3 text-sm text-[#272624] outline-none focus:outline-2 focus:outline-[#f3b48f]";

  return (
    <form onSubmit={send} className="mt-5 grid gap-3 text-sm text-[#fdf3ed]">
      <label>
        Subject
        <input
          required
          minLength={3}
          maxLength={120}
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          className={`${field} h-11`}
        />
      </label>
      <label>
        Message
        <textarea
          required
          minLength={10}
          maxLength={4000}
          rows={5}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          className={`${field} resize-y py-2`}
        />
      </label>
      {status && <p role={status.error ? "alert" : "status"}>{status.text}</p>}
      <button
        type="submit"
        disabled={busy}
        className="cpd-focus h-11 cursor-pointer justify-self-start rounded-full bg-[#fdf3ed] px-5 text-sm font-semibold text-[#8a3610] disabled:opacity-60"
      >
        {busy ? "Sending…" : "Send message"}
      </button>
    </form>
  );
}
