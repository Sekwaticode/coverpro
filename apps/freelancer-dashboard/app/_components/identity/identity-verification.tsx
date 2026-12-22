"use client";

// Same file in the freelancer and agency dashboards (keep in sync).
import { useAuth } from "@clerk/nextjs";
import { Icon } from "@iconify/react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

type Verification = {
  required: boolean;
  verified: boolean;
  status: "PENDING" | "PASSED" | "FAILED" | "REVIEW" | null;
  failureReason: string | null;
};

type DocumentType = "SA_ID" | "PASSPORT" | "REFUGEE_ID";

const documents: { id: DocumentType; label: string }[] = [
  { id: "SA_ID", label: "South African ID" },
  { id: "PASSPORT", label: "Passport" },
  { id: "REFUGEE_ID", label: "Refugee ID" },
];

// ISO 3166 alpha-3, the passports most often used by pros in SA first.
const countries = [
  ["ZWE", "Zimbabwe"], ["MOZ", "Mozambique"], ["LSO", "Lesotho"], ["MWI", "Malawi"],
  ["ZMB", "Zambia"], ["BWA", "Botswana"], ["SWZ", "Eswatini"], ["NAM", "Namibia"],
  ["COD", "DR Congo"], ["NGA", "Nigeria"], ["GHA", "Ghana"], ["KEN", "Kenya"],
  ["ETH", "Ethiopia"], ["SOM", "Somalia"], ["AGO", "Angola"], ["TZA", "Tanzania"],
  ["ZAF", "South Africa"], ["GBR", "United Kingdom"], ["IND", "India"], ["PAK", "Pakistan"],
  ["CHN", "China"],
];

const MAX_PHOTO_BYTES = 3 * 1024 * 1024;

const readFile = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("The photo could not be read."));
    reader.readAsDataURL(file);
  });

export function useIdentityVerification() {
  const { getToken } = useAuth();
  return useQuery<Verification>({
    queryKey: ["identity-verification"],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/identity/verification?role=freelancer`,
        { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "Could not check your verification.");
      return result.data;
    },
    // Keep looking while the person finishes the selfie in another tab.
    refetchInterval: (query) => (query.state.data?.status === "PENDING" ? 8_000 : false),
  });
}

/** The signed-in pro's own identity check: status, and the form to start one. */
export function IdentityVerification({ scope }: { scope?: "agency" }) {
  const { getToken } = useAuth();
  const { data, isLoading, isError, error: loadError } = useIdentityVerification();
  const [documentType, setDocumentType] = useState<DocumentType>("SA_ID");
  const [idNumber, setIdNumber] = useState("");
  const [country, setCountry] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);

  const start = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (documentType !== "SA_ID" && !photo) {
      setError("Add a photo of your document.");
      return;
    }
    if (photo && photo.size > MAX_PHOTO_BYTES) {
      setError("The photo must be 3 MB or smaller.");
      return;
    }
    setBusy(true);
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/identity/verifications?role=freelancer${scope ? `&scope=${scope}` : ""}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            documentType,
            consent,
            ...(documentType === "SA_ID"
              ? { idNumber }
              : {
                  imageBase64: photo ? await readFile(photo) : undefined,
                  ...(documentType === "PASSPORT" ? { country } : {}),
                }),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok || !result.data?.url) {
        throw new Error(result.message || "The identity check could not start.");
      }
      window.location.assign(result.data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The identity check could not start.");
      setBusy(false);
    }
  };

  if (isLoading) return <div className="h-32 animate-pulse rounded-2xl bg-[#f6f1ed]" />;
  if (isError) return <p className="text-sm text-[#a65050]">{loadError.message}</p>;
  if (!data) return null;

  if (data.verified) {
    return (
      <p className="flex items-center gap-2 rounded-2xl border border-[#ebd2c3] bg-[#fde9e0] p-5 text-sm font-semibold text-[#cf4a1c]">
        <Icon icon="solar:verified-check-bold" width="20" />
        Your identity is verified.
      </p>
    );
  }
  if (data.status === "REVIEW") {
    return (
      <div className="rounded-2xl border border-[#ebd9b0] bg-[#fdf6e6] p-5">
        <p className="text-sm font-semibold text-[#7d6420]">Your documents are being reviewed</p>
        <p className="mt-1 text-xs leading-5 text-[#6f6975]">
          We&apos;ll email you, usually within 2 working days.
        </p>
      </div>
    );
  }
  if (data.status === "PENDING" && !retry) {
    return (
      <div className="rounded-2xl border border-black/8 p-5">
        <p className="text-sm font-semibold">Waiting for your selfie check</p>
        <p className="mt-1 text-xs leading-5 text-[#6f6975]">
          This updates by itself once you&apos;ve finished it. The link works once and expires after
          10 minutes.
        </p>
        <button
          type="button"
          onClick={() => setRetry(true)}
          className="mt-3 h-9 cursor-pointer rounded-full border border-black/10 px-3 text-xs font-semibold hover:bg-black/3"
        >
          Start again
        </button>
      </div>
    );
  }

  const input =
    "h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm font-normal outline-none focus:border-[#e8552a] focus:ring-3 focus:ring-[#f6ddce]";

  return (
    <form onSubmit={start} className="grid gap-4">
      {data.status === "FAILED" && data.failureReason && (
        <p className="rounded-xl bg-[#fff0ee] px-4 py-3 text-xs font-medium text-[#9a4d45]">
          Last check: {data.failureReason}
        </p>
      )}
      <fieldset>
        <legend className="text-xs font-semibold">Which document will you use?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {documents.map((document) => (
            <label
              key={document.id}
              className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm ${
                documentType === document.id ? "border-[#e8552a] bg-[#fde9e0]" : "border-black/10"
              }`}
            >
              <input
                type="radio"
                name="identity-document"
                checked={documentType === document.id}
                onChange={() => setDocumentType(document.id)}
                className="accent-[#e8552a]"
              />
              {document.label}
            </label>
          ))}
        </div>
      </fieldset>

      {documentType === "SA_ID" ? (
        <label className="grid gap-2 text-xs font-semibold">
          ID number
          <input
            required
            inputMode="numeric"
            autoComplete="off"
            maxLength={16}
            value={idNumber}
            onChange={(event) => setIdNumber(event.target.value)}
            className={input}
          />
        </label>
      ) : (
        <>
          {documentType === "PASSPORT" && (
            <label className="grid gap-2 text-xs font-semibold">
              Country that issued it
              <select
                value={country}
                onChange={(event) => setCountry(event.target.value)}
                className={input}
              >
                <option value="">Another country</option>
                {countries.map(([code, name]) => (
                  <option key={code} value={code}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="grid gap-2 text-xs font-semibold">
            Photo of the page with your picture (JPEG, PNG or WebP, up to 3 MB)
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setPhoto(event.target.files?.[0] ?? null)}
              className="text-sm font-normal"
            />
          </label>
        </>
      )}

      <label className="flex items-start gap-2 text-xs leading-5 text-[#706a64]">
        <input
          type="checkbox"
          checked={consent}
          onChange={(event) => setConsent(event.target.checked)}
          className="mt-1 accent-[#e8552a]"
        />
        I agree that CoverPro sends my document details and a selfie to VerifyNow, which checks them
        {documentType === "SA_ID" ? " with Home Affairs" : ""}. CoverPro keeps the result, not the
        document or the pictures.
      </label>

      {error && (
        <p className="rounded-xl bg-[#fff0ee] px-4 py-3 text-xs font-medium text-[#9a4d45]" role="alert">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy || !consent}
        className="h-11 cursor-pointer justify-self-start rounded-full bg-[#1b1522] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
      >
        {busy ? "Starting…" : "Continue to selfie check"}
      </button>
    </form>
  );
}
