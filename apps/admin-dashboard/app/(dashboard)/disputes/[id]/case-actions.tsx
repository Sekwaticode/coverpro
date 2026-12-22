"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";

const fieldClass =
  "w-full rounded-xl border border-black/10 bg-white p-3 text-xs font-normal outline-none focus:border-[#e8552a]";
const buttonClass =
  "mt-3 h-10 w-full cursor-pointer rounded-xl bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";

/** Posts to the dispute, then reloads the case and its chat. */
const useDisputeAction = (disputeId: string) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async (path: string, body: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/disputes/${disputeId}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      router.refresh();
      void queryClient.invalidateQueries({ queryKey: ["dispute-chat", disputeId] });
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : "That didn't work. Please try again.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { run, busy, error };
};

function ErrorText({ message }: { message: string }) {
  return message ? (
    <p className="mt-2 text-xs text-[#9a5953]" role="alert">
      {message}
    </p>
  ) : null;
}

export function AskForm({ disputeId, open }: { disputeId: string; open: boolean }) {
  const { run, busy, error } = useDisputeAction(disputeId);
  const [target, setTarget] = useState(open ? "PRO" : "NOTE");
  const [body, setBody] = useState("");
  // The dispute can be closed while this form is on screen.
  const note = !open || target === "NOTE";

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        const sent = await run(
          "entries",
          note ? { kind: "NOTE", body } : { kind: "REQUEST", requestedFrom: target, body },
        );
        if (sent) setBody("");
      }}
    >
      {open && (
        <label className="mb-3 block text-xs font-semibold">
          To
          <select
            value={target}
            onChange={(event) => setTarget(event.target.value)}
            className={`${fieldClass} mt-1.5`}
          >
            <option value="PRO">The pro</option>
            <option value="CLIENT">The client</option>
            <option value="BOTH">Both sides</option>
            <option value="NOTE">Nobody: private note</option>
          </select>
        </label>
      )}
      <textarea
        aria-label={note ? "Private note" : "What do you need?"}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={2000}
        placeholder={
          note
            ? "Only CoverPro admins can see this."
            : "e.g. Please upload the completed work and the source files."
        }
        className={`${fieldClass} min-h-24 resize-none`}
      />
      {!note && (
        <p className="mt-1 text-[11px] leading-4 text-[#6f6975]">
          They get a notification and an email. Both sides can see the request and the answers.
        </p>
      )}
      <ErrorText message={error} />
      <button type="submit" disabled={busy || body.trim().length < 3} className={buttonClass}>
        {busy ? "Saving…" : note ? "Save note" : "Send request"}
      </button>
    </form>
  );
}

/** For when the pro caused the cancellation. Otherwise CoverPro has already paid the fee. */
export function ChargeFeeForm({ disputeId }: { disputeId: string }) {
  const { run, busy, error } = useDisputeAction(disputeId);
  const [amount, setAmount] = useState("");
  const value = Number(amount);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (window.confirm(`Charge the pro a R${value.toFixed(2)} refund fee?`)) {
          void run("refund-fee", { amount: value });
        }
      }}
    >
      <p className="mb-3 text-[11px] leading-4 text-[#6f6975]">
        CoverPro is covering this. If the pro was at fault, charge them what TradeSafe took from
        CoverPro&apos;s wallet. It comes off their next bookings.
      </p>
      <label className="block text-xs font-semibold">
        Refund fee (R)
        <input
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
          className={`${fieldClass} mt-1.5`}
        />
      </label>
      <ErrorText message={error} />
      <button type="submit" disabled={busy || !(value > 0)} className={buttonClass}>
        {busy ? "Saving…" : "Charge the pro"}
      </button>
    </form>
  );
}

export function WaiveFeeButton({ disputeId }: { disputeId: string }) {
  const { run, busy, error } = useDisputeAction(disputeId);
  return (
    <>
      <ErrorText message={error} />
      <button
        type="button"
        disabled={busy}
        onClick={() => {
          if (window.confirm("Waive this fee? CoverPro covers it instead.")) {
            void run("refund-fee-waiver", {});
          }
        }}
        className={buttonClass}
      >
        {busy ? "Saving…" : "Waive the fee"}
      </button>
    </>
  );
}

export function ResolveForm({ disputeId, inEscrow }: { disputeId: string; inEscrow: string }) {
  const { run, busy, error } = useDisputeAction(disputeId);
  const [resolution, setResolution] = useState("");
  const [cancelContract, setCancelContract] = useState(false);

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void run("resolve", { resolution: resolution.trim(), cancelContract });
      }}
    >
      <p className="mb-3 rounded-xl bg-[#f5f0de] px-3 py-2 text-[11px] leading-4 text-[#82723f]">
        {`This doesn't move money. ${inEscrow} isn't approved yet: the client can still approve the work, or it can be refunded through TradeSafe.`}
      </p>
      <textarea
        aria-label="Outcome"
        value={resolution}
        onChange={(event) => setResolution(event.target.value)}
        maxLength={1000}
        placeholder="What you decided and why. Sent to both sides."
        className={`${fieldClass} min-h-28 resize-none`}
      />
      <label className="mt-2 flex items-start gap-2 text-[11px] leading-4 text-[#6f6975]">
        <input
          type="checkbox"
          checked={cancelContract}
          onChange={(event) => setCancelContract(event.target.checked)}
          className="mt-0.5"
        />
        The remaining escrow was already refunded with TradeSafe: also cancel the contract.
      </label>
      <ErrorText message={error} />
      <button type="submit" disabled={busy || resolution.trim().length < 10} className={buttonClass}>
        {busy ? "Saving…" : "Resolve and tell both sides"}
      </button>
    </form>
  );
}
