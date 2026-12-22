"use client";

// Same file in the client, freelancer and agency dashboards (keep in sync).
import { useAuth } from "@clerk/nextjs";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { FileLinks, FilePicker, readFiles, type StoredFile } from "./file-picker";

type Entry = {
  id: string;
  kind: "STATEMENT" | "REQUEST";
  authorRole: "CLIENT" | "PRO" | "ADMIN";
  requestedFrom: "CLIENT" | "PRO" | "BOTH" | null;
  body: string;
  files: StoredFile[];
  createdAt: string;
};

const formatTime = (value: string) =>
  new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(
    new Date(value),
  );

/** Both sides' statements and files in an open dispute, and a form to add your own. */
export function DisputeEvidence({
  contractId,
  disputeId,
  side,
  scope,
}: {
  contractId: string;
  disputeId: string;
  side: "client" | "pro";
  scope?: "agency";
}) {
  const { getToken } = useAuth();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const me = side === "client" ? "CLIENT" : "PRO";
  const other = side === "client" ? "pro" : "client";

  const call = async (init?: { method: string; body: string }) => {
    const token = await getToken();
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}/contracts/${contractId}/disputes/${disputeId}/entries?role=${side === "client" ? "client" : "freelancer"}${scope ? `&scope=${scope}` : ""}`,
      {
        ...init,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    return result.data;
  };

  const entries = useQuery<Entry[]>({
    queryKey: ["dispute-entries", disputeId, scope ?? "default"],
    queryFn: () => call(),
  });

  const send = async () => {
    setBusy(true);
    setError("");
    try {
      await call({
        method: "POST",
        body: JSON.stringify({ body: body.trim(), files: await readFiles(files) }),
      });
      setBody("");
      setFiles([]);
      await entries.refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const author = (entry: Entry) => {
    if (entry.authorRole === me) return "You";
    if (entry.authorRole !== "ADMIN") return `The ${other}`;
    if (entry.requestedFrom === "BOTH") return "CoverPro asked you both";
    return entry.requestedFrom === me ? "CoverPro asked you" : `CoverPro asked the ${other}`;
  };

  return (
    <div className="mt-4 border-t border-[#e3c4c0] pt-4">
      <p className="text-xs font-semibold">Statements and evidence</p>
      {entries.isError && (
        <p className="mt-2 text-xs text-[#a65050]" role="alert">
          This couldn&apos;t be loaded.{" "}
          <button
            type="button"
            onClick={() => void entries.refetch()}
            className="cursor-pointer font-semibold underline"
          >
            Try again
          </button>
        </p>
      )}
      {entries.data?.length === 0 && (
        <p className="mt-1 text-xs text-[#6f6975]">Nothing has been added yet.</p>
      )}
      <ul className="mt-2 space-y-2">
        {entries.data?.map((entry) => (
          <li
            key={entry.id}
            className={`rounded-xl border p-3 ${
              entry.kind === "REQUEST"
                ? "border-[#e8b48f] bg-[#fdf3ec]"
                : "border-black/7 bg-white"
            }`}
          >
            <p className="flex flex-wrap justify-between gap-x-3 text-[11px]">
              <span className="font-semibold">{author(entry)}</span>
              <span className="text-[#6f6975]">{formatTime(entry.createdAt)}</span>
            </p>
            <p className="mt-1 text-xs leading-5 break-words whitespace-pre-wrap text-[#4d4a46]">
              {entry.body}
            </p>
            <FileLinks files={entry.files} />
          </li>
        ))}
      </ul>

      <label className="mt-4 block text-xs font-semibold">
        Add your side
        <textarea
          value={body}
          disabled={busy}
          onChange={(event) => setBody(event.target.value)}
          maxLength={4000}
          placeholder={
            side === "client"
              ? "What was agreed, what you received, and what your files show."
              : "What was agreed, what you delivered, and what your files show."
          }
          className="mt-2 min-h-24 w-full resize-none rounded-xl border border-black/10 bg-white p-3 text-sm font-normal outline-none focus:border-[#e8552a]"
        />
      </label>
      <div className="mt-2">
        <FilePicker
          label={side === "client" ? "Add photos or files" : "Upload completed work or files"}
          files={files}
          disabled={busy}
          onChange={setFiles}
        />
      </div>
      {error && (
        <p className="mt-2 text-xs text-[#a65050]" role="alert">
          {error}
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[10px] text-[#6f6975]">
          Shared with CoverPro and the {other}. It can&apos;t be edited afterwards.
        </p>
        <button
          type="button"
          disabled={busy || body.trim().length < 10}
          onClick={() => void send()}
          className="h-9 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Sending…" : "Send"}
        </button>
      </div>
    </div>
  );
}
