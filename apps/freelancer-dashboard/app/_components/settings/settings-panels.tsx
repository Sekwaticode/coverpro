"use client";

import { Icon } from "@iconify/react";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useAuth, useReverification, useSession, useUser } from "@clerk/nextjs";
import type {
  SessionWithActivitiesResource,
  TOTPResource,
} from "@clerk/shared/types";
import { format } from "timeago.js";
import { IdentityVerification } from "../identity/identity-verification";
import { DeleteAccount } from "./delete-account";

// Loaded only when someone sets up two-factor sign-in.
const QRCodeSVG = dynamic(() => import("qrcode.react").then((module) => module.QRCodeSVG), { ssr: false });

const extractClerkError = (error: unknown): string => {
  if (error && typeof error === "object" && "errors" in error) {
    const errors = (
      error as { errors?: Array<{ longMessage?: string; message?: string }> }
    ).errors;
    if (errors?.[0]) {
      return (
        errors[0].longMessage || errors[0].message || "Something went wrong."
      );
    }
  }
  const message = error instanceof Error ? error.message : "";
  if (/network ?error|failed to fetch|load failed/i.test(message)) {
    return "We couldn't connect. Please check your internet connection and try again.";
  }
  // Clerk's own runtime errors are written for developers.
  return message && !/clerk|https?:\/\//i.test(message)
    ? message
    : "Something went wrong. Please try again.";
};

const inputClass =
  "mt-2 h-11 w-full rounded-xl border border-black/10 px-3 text-sm font-normal outline-none focus:border-[#e8552a]";

const Panel = ({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: React.ReactNode;
}) => (
  <section className="overflow-hidden rounded-2xl border border-black/8 bg-white">
    <header className="border-b border-black/7 px-5 py-5 sm:px-6">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-1 text-xs text-[#6f6975]">{description}</p>
    </header>
    {children}
  </section>
);

const EarningsHistorySkeleton = () => (
  <div aria-label="Loading recent earnings" role="status">
    {Array.from({ length: 4 }).map((_, index) => (
      <div
        key={index}
        className={`flex animate-pulse items-center gap-4 px-5 py-4 sm:px-6 ${index ? "border-t border-black/6" : ""}`}
      >
        <div className="min-w-0 flex-1">
          <div className="h-3.5 w-40 rounded-full bg-[#e6e1d9]" />
          <div className="mt-2 h-3 w-56 max-w-full rounded-full bg-[#f1ede6]" />
        </div>
        <div className="text-right">
          <div className="ml-auto h-3.5 w-14 rounded-full bg-[#e6e1d9]" />
          <div className="mt-2 ml-auto h-3 w-10 rounded-full bg-[#f1ede6]" />
        </div>
      </div>
    ))}
  </div>
);

const formatCurrency = (value: number) =>
  `R${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

function StatTile({
  label,
  value,
  tooltip,
}: {
  label: string;
  value: string;
  tooltip?: string;
}) {
  return (
    <div className="rounded-xl bg-[#faf7f2] p-4">
      <p className="flex items-center gap-1.5 text-[11px] text-[#6f6975]">
        {label}
        {tooltip && (
          <span className="group relative inline-flex">
            <button
              type="button"
              aria-label={`${label} info`}
              className="flex h-4 w-4 cursor-help items-center justify-center rounded-full border border-[#908375] text-[10px] font-bold text-[#cf4a1c]"
            >
              ?
            </button>
            <span className="pointer-events-none absolute left-0 bottom-6 z-20 hidden w-56 rounded-xl bg-[#1b1522] p-3 text-left text-[11px] leading-5 font-normal text-white shadow-xl group-hover:block group-focus-within:block">
              {tooltip}
            </span>
          </span>
        )}
      </p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
    </div>
  );
}

export function EarningsPanel({
  onDownloadStatement,
}: {
  onDownloadStatement: () => void;
}) {
  const { user } = useUser();
  const { getToken } = useAuth();

  const { data: earnings, isLoading: earningsLoading } = useQuery({
    queryKey: ["freelancer-earnings-overview"],
    enabled: Boolean(user),
    queryFn: async () => {
      const token = await getToken();

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/freelancer/earnings/overview?role=freelancer`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "Your earnings could not be loaded.");
      }

      return result.data as {
        lifetime: number;
        totalFees: number;
        recentEarnings: Array<{
          id: string;
          title: string;
          client: string;
          grossAmount: number;
          feeAmount: number;
          amount: number;
          date: string;
        }>;
      };
    },
  });

  return (
    <Panel
      title="Earnings"
      description="What you've earned from approved milestones. TradeSafe pays it to your bank account."
    >
      <div className="grid gap-3 border-b border-black/7 p-5 sm:grid-cols-2 sm:p-6">
        <StatTile
          label="Lifetime earnings"
          tooltip="After fees. TradeSafe releases each approved milestone within 1 day."
          value={earnings ? formatCurrency(earnings.lifetime) : "..."}
        />
        <StatTile
          label="CoverPro & TradeSafe fees"
          value={earnings ? `-${formatCurrency(earnings.totalFees)}` : "..."}
        />
      </div>
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <h3 className="text-sm font-semibold">Recent earnings</h3>
        <div className="flex flex-wrap items-center gap-3">
          {!!earnings?.lifetime && (
            <>
              <button
                type="button"
                onClick={onDownloadStatement}
                className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-[#cf4a1c] hover:underline"
              >
                <Icon icon="solar:download-minimalistic-linear" width="15" />{" "}
                Download earnings statement
              </button>
            </>
          )}
        </div>
      </div>
      {earningsLoading ? (
        <EarningsHistorySkeleton />
      ) : earnings?.recentEarnings.length ? (
        earnings.recentEarnings.map((item, index) => (
          <div
            key={item.id}
            className={`flex items-center gap-4 px-5 py-4 sm:px-6 ${index ? "border-t border-black/6" : ""}`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{item.title}</p>
              <p className="mt-1 truncate text-xs text-[#6f6975]">
                {item.client} ·{" "}
                {new Date(item.date).toLocaleDateString("en-US", {
                  month: "long",
                  day: "numeric",
                  year: "numeric",
                })}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[10px] text-[#9f9b96]">
                {formatCurrency(item.grossAmount)} · −
                {formatCurrency(item.feeAmount)} fee (
                {item.grossAmount > 0
                  ? Math.round(
                      (item.feeAmount / item.grossAmount) * 100,
                    )
                  : 0}
                %)
              </p>
              <p className="mt-0.5 text-sm font-semibold">
                {formatCurrency(item.amount)}
              </p>
            </div>
          </div>
        ))
      ) : (
        <p className="px-5 py-8 text-center text-sm text-[#6f6975] sm:px-6">
          No earnings yet.
        </p>
      )}
    </Panel>
  );
}

export function IdentityVerificationPanel() {
  return (
    <Panel
      title="Identity verification"
      description="Clients only book verified pros. You need this before you can publish services or accept bookings."
    >
      <div className="p-5 sm:p-6">
        <IdentityVerification />
      </div>
    </Panel>
  );
}

interface AgencyData {
  id: string;
  name: string;
  professionalTitle: string | null;
  size: string;
  specialty: string;
  website: string | null;
  overview: string;
  tags: string[];
  isOnboarded: boolean;
  createdAt: string | null;
}

export function AgencyPanel() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [setupStarted, setSetupStarted] = useState(false);

  const { data: agency, isLoading } = useQuery({
    queryKey: ["agency-mine"],
    queryFn: async () => {
      const token = await getToken();

      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/agency/mine?role=freelancer`,
        {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        },
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || "The company could not be loaded.");
      }

      return result.data as AgencyData | null;
    },
  });

  if (isLoading) {
    return (
      <Panel title="Agency" description="Loading your company workspace...">
        <div className="p-5 sm:p-6">
          <div className="h-32 animate-pulse rounded-xl bg-[#f1ede6]" />
        </div>
      </Panel>
    );
  }

  if (agency) {
    return (
      <Panel
        title="Company workspace"
        description="Your company profile as clients will see it."
      >
        <div className="p-6 text-center sm:p-10">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fde9e0] text-[#cf4a1c]">
            <Icon icon="solar:buildings-2-bold" width="31" />
          </span>
          <h3 className="mt-5 text-xl font-semibold">{agency.name} is ready</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6f6975]">
            Complete the company profile, invite specialists, and choose which
            members can work on bookings for the company.
          </p>
          <div className="mx-auto mt-6 grid max-w-md gap-3 text-left sm:grid-cols-2">
            <StatTile label="Team size" value={agency.size} />
            <StatTile label="Specialty" value={agency.specialty} />
          </div>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <a
              href={process.env.NEXT_PUBLIC_AGENCY_DASHBOARD}
              className="h-11 inline-flex items-center rounded-full bg-[#1b1522] px-5 text-sm font-semibold text-white!"
            >
              Open company workspace
            </a>
            <a
              href={`${process.env.NEXT_PUBLIC_AGENCY_DASHBOARD}/team`}
              className="h-11 inline-flex items-center rounded-full border border-black/10 px-5 text-sm font-semibold"
            >
              Invite team members
            </a>
          </div>
        </div>
      </Panel>
    );
  }

  if (setupStarted) {
    return (
      <AgencySetupForm
        onBack={() => setSetupStarted(false)}
        onCreated={(created) => {
          queryClient.setQueryData(["agency-mine"], created);
        }}
      />
    );
  }

  return (
    <Panel
      title="Create a company"
      description="Build a team workspace while keeping your individual pro profile."
    >
      <div className="grid gap-6 p-5 sm:p-6">
        <section className="overflow-hidden rounded-2xl bg-[#1b1522] p-6 text-white sm:p-7">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-[#d7a98f]">
            <Icon icon="solar:buildings-2-linear" width="23" />
          </span>
          <h3 className="mt-5 text-2xl font-semibold tracking-[-0.035em]">
            Win larger projects together.
          </h3>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/65">
            A company workspace lets you present a combined team, take company
            bookings, coordinate delivery, and manage shared contracts.
          </p>
          <button
            type="button"
            onClick={() => setSetupStarted(true)}
            className="mt-6 h-11 cursor-pointer rounded-full bg-white px-5 text-sm font-semibold text-[#1b1522]"
          >
            Start company setup
          </button>
        </section>

        <div className="grid gap-3 sm:grid-cols-3">
          {[
            [
              "Keep your profile",
              "Continue working independently whenever you choose.",
              "solar:user-circle-linear",
            ],
            [
              "Invite specialists",
              "Build a trusted roster and assign clear company roles.",
              "solar:users-group-rounded-linear",
            ],
            [
              "Manage together",
              "Centralize bookings, contracts, messages, and payouts.",
              "solar:widget-5-linear",
            ],
          ].map(([title, detail, icon]) => (
            <article
              key={title}
              className="rounded-xl border border-black/7 p-4"
            >
              <Icon icon={icon} width="21" className="text-[#cf4a1c]" />
              <h4 className="mt-3 text-sm font-semibold">{title}</h4>
              <p className="mt-1.5 text-xs leading-5 text-[#6f6975]">
                {detail}
              </p>
            </article>
          ))}
        </div>

        <div className="rounded-xl bg-[#f1ede6] p-4 text-xs leading-6 text-[#6f6975]">
          <strong className="text-[#362e40]">Before you begin:</strong> Creating
          a company does not replace or hide your individual pro account.
        </div>
      </div>
    </Panel>
  );
}

const agencySizeOptions = [
  "2–5 members",
  "6–10 members",
  "11–25 members",
  "26+ members",
];

const agencySpecialtyOptions = [
  "Web & software development",
  "Design & branding",
  "Content creation & social media",
  "Photography & video",
  "Events & entertainment",
  "Beauty, makeup & tattoo",
  "Home services & trades",
  "Other services",
];

function AgencySetupForm({
  onBack,
  onCreated,
}: {
  onBack: () => void;
  onCreated: (agency: AgencyData) => void;
}) {
  const { getToken } = useAuth();
  const [name, setName] = useState("");
  const [size, setSize] = useState("");
  const [specialty, setSpecialty] = useState("");
  const [website, setWebsite] = useState("");
  const [overview, setOverview] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isComplete =
    name.trim().length > 0 &&
    size.length > 0 &&
    specialty.length > 0 &&
    overview.trim().length > 0 &&
    confirmed;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!isComplete) return;

    setSaving(true);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/agency?role=freelancer`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            name: name.trim(),
            size,
            specialty,
            website: website.trim() || undefined,
            overview: overview.trim(),
          }),
        },
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.message || "The company could not be created.");
      }
      onCreated(result.data as AgencyData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The company could not be created.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Create a company"
      description="Set up the workspace clients will see when working with your team."
    >
      <form onSubmit={(event) => void submit(event)} className="grid gap-5 p-5 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Company name
            <input
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Khumalo Builders"
              className={inputClass}
            />
          </label>
          <label className="text-xs font-semibold">
            Company size
            <select
              required
              value={size}
              onChange={(event) => setSize(event.target.value)}
              className="mt-2 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm font-normal outline-none focus:border-[#e8552a]"
            >
              <option value="" disabled>
                Select team size
              </option>
              {agencySizeOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            Primary specialty
            <select
              required
              value={specialty}
              onChange={(event) => setSpecialty(event.target.value)}
              className="mt-2 h-11 w-full rounded-xl border border-black/10 bg-white px-3 text-sm font-normal outline-none focus:border-[#e8552a]"
            >
              <option value="" disabled>
                Select a specialty
              </option>
              {agencySpecialtyOptions.map((option) => (
                <option key={option}>{option}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold">
            Website{" "}
            <span className="font-normal text-[#8f8b87]">(optional)</span>
            <input
              type="url"
              value={website}
              onChange={(event) => setWebsite(event.target.value)}
              placeholder="https://yourcompany.co.za"
              className={inputClass}
            />
          </label>
        </div>
        <label className="text-xs font-semibold">
          Company overview
          <textarea
            required
            rows={4}
            value={overview}
            onChange={(event) => setOverview(event.target.value)}
            placeholder="Describe your team, expertise, and the outcomes you deliver…"
            className="mt-2 w-full resize-none rounded-xl border border-black/10 p-3 text-sm font-normal outline-none focus:border-[#e8552a]"
          />
        </label>
        <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-[#faf7f2] p-4 text-xs leading-5 text-[#6e6a66]">
          <input
            required
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[#e8552a]"
          />
          I confirm that I am authorized to create and administer this company
          workspace.
        </label>
        {error && <p className="text-xs text-red-600">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onBack}
            disabled={saving}
            className="h-11 cursor-pointer rounded-full border border-black/10 px-5 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={!isComplete || saving}
            className="h-11 cursor-pointer rounded-full bg-[#1b1522] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
          >
            {saving ? "Creating..." : "Create company"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

function PasswordSection() {
  const { user } = useUser();
  const updatePassword = useReverification(
    (params: {
      currentPassword?: string;
      newPassword: string;
      signOutOfOtherSessions: boolean;
    }) => user?.updatePassword(params),
  );
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [signOutOthers, setSignOutOthers] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    setSuccess(false);

    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }

    setSaving(true);
    try {
      await updatePassword({
        currentPassword: user?.passwordEnabled ? currentPassword : undefined,
        newPassword,
        signOutOfOtherSessions: signOutOthers,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Panel
      title="Password"
      description={
        user?.passwordEnabled
          ? "Update the password you use to sign in."
          : "Set a password to sign in without a code or social login."
      }
    >
      <form
        onSubmit={(event) => void submit(event)}
        className="grid gap-4 p-5 sm:p-6"
      >
        {user?.passwordEnabled && (
          <label className="text-xs font-semibold">
            Current password
            <input
              required
              type="password"
              placeholder="********"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-semibold">
            New password
            <input
              required
              type="password"
              placeholder="********"
              autoComplete="new-password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              className={inputClass}
            />
          </label>
          <label className="text-xs font-semibold">
            Confirm new password
            <input
              required
              type="password"
              placeholder="********"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              className={inputClass}
            />
          </label>
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-xs font-semibold text-[#6e6a66]">
          <input
            type="checkbox"
            checked={signOutOthers}
            onChange={(event) => setSignOutOthers(event.target.checked)}
            className="h-4 w-4 accent-[#e8552a]"
          />
          Sign out of all other devices
        </label>
        {error && <p className="text-xs text-red-600">{error}</p>}
        {success && (
          <p className="text-xs font-semibold text-[#cf4a1c]">
            Your password has been updated.
          </p>
        )}
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="h-11 cursor-pointer rounded-full bg-[#1b1522] px-5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving
              ? "Saving..."
              : user?.passwordEnabled
                ? "Update password"
                : "Set password"}
          </button>
        </div>
      </form>
    </Panel>
  );
}

function TwoFactorSection() {
  const { user } = useUser();
  const createTOTP = useReverification(() => user?.createTOTP());
  const disableTOTP = useReverification(() => user?.disableTOTP());
  const [totp, setTotp] = useState<TOTPResource | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const enabled = Boolean(user?.twoFactorEnabled);

  const startSetup = async () => {
    setError("");
    setBusy(true);
    try {
      const created = await createTOTP();
      setTotp(created ?? null);
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const cancelSetup = () => {
    setTotp(null);
    setCode("");
    setError("");
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await user?.verifyTOTP({ code });
      await user?.reload();
      setTotp(null);
      setCode("");
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  const disable = async () => {
    setBusy(true);
    setError("");
    try {
      await disableTOTP();
      await user?.reload();
    } catch (err) {
      setError(extractClerkError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel
      title="Two-factor authentication"
      description="Add an extra layer of security using an authenticator app."
    >
      <div className="grid gap-4 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-black/8 bg-[#f6f3ee] p-5 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <span
              className={`flex h-11 w-11 items-center justify-center rounded-xl bg-white ${enabled ? "text-[#cf4a1c]" : "text-[#9f9b96]"}`}
            >
              <Icon icon="solar:shield-keyhole-linear" width="22" />
            </span>
            <div>
              <h3 className="text-sm font-semibold">
                {enabled
                  ? "Two-factor authentication is on"
                  : "Authenticator app"}
              </h3>
              <p className="mt-1 text-xs text-[#6f6975]">
                {enabled
                  ? "Codes from your authenticator app are required at sign-in."
                  : "Use an app like Google Authenticator or 1Password."}
              </p>
            </div>
          </div>
          {enabled ? (
            <button
              type="button"
              onClick={() => void disable()}
              disabled={busy}
              className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
            >
              Disable
            </button>
          ) : (
            !totp && (
              <button
                type="button"
                onClick={() => void startSetup()}
                disabled={busy}
                className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Starting..." : "Enable 2FA"}
              </button>
            )
          )}
        </div>

        {totp && (
          <form
            onSubmit={(event) => void verify(event)}
            className="grid gap-4 rounded-2xl border border-black/8 p-5"
          >
            <p className="text-xs leading-5 text-[#6f6975]">
              Scan this into your authenticator app, or enter the setup key
              manually, then confirm with the 6-digit code it generates.
            </p>
            {totp.uri && (
              // Drawn in the browser: this holds the secret, so it must never go to another site.
              <QRCodeSVG
                value={totp.uri}
                title="Authenticator QR code"
                size={180}
                marginSize={2}
                className="rounded-xl border border-black/8"
              />
            )}
            {totp.secret && (
              <p className="rounded-xl bg-[#faf7f2] px-3 py-2 font-mono text-xs break-all">
                {totp.secret}
              </p>
            )}
            <label className="text-xs font-semibold">
              Verification code
              <input
                required
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                className={inputClass}
                placeholder="123456"
              />
            </label>
            {error && <p className="text-xs text-red-600">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={cancelSetup}
                className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? "Verifying..." : "Verify & enable"}
              </button>
            </div>
          </form>
        )}
        {!totp && error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </Panel>
  );
}

const formatSessionDevice = (session: SessionWithActivitiesResource) => {
  const activity = session.latestActivity;
  const browser = activity?.browserName || "Unknown browser";
  const device = activity?.isMobile
    ? "Mobile"
    : activity?.deviceType || "Desktop";
  const place = [activity?.city, activity?.country].filter(Boolean).join(", ");
  return { browser, device, place };
};

function ActiveSessionsSection() {
  const { user } = useUser();
  const { session: currentSession } = useSession();
  const [sessions, setSessions] = useState<
    SessionWithActivitiesResource[] | null
  >(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    user
      .getSessions()
      .then(setSessions)
      .catch(() => setSessions([]));
  }, [user]);

  const revoke = async (target: SessionWithActivitiesResource) => {
    setBusyId(target.id);
    try {
      await target.revoke();
      setSessions(
        (prev) => prev?.filter((item) => item.id !== target.id) ?? null,
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Panel
      title="Active devices"
      description="Devices currently signed in to your account."
    >
      {sessions === null ? (
        <div className="p-5 sm:p-6">
          <div className="h-14 animate-pulse rounded-xl bg-[#f1ede6]" />
        </div>
      ) : sessions.length === 0 ? (
        <p className="px-5 py-8 text-center text-sm text-[#6f6975] sm:px-6">
          No active sessions found.
        </p>
      ) : (
        <div>
          {sessions.map((item, index) => {
            const { browser, device, place } = formatSessionDevice(item);
            const isCurrent = item.id === currentSession?.id;
            return (
              <div
                key={item.id}
                className={`flex items-center gap-4 px-5 py-4 sm:px-6 ${index ? "border-t border-black/6" : ""}`}
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#faf7f2] text-[#cf4a1c]">
                  <Icon
                    icon={
                      device === "Mobile"
                        ? "solar:smartphone-linear"
                        : "solar:laptop-linear"
                    }
                    width="17"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">
                    {browser} · {device}
                    {isCurrent && (
                      <span className="ml-2 rounded-full bg-[#fde9e0] px-2 py-0.5 text-[10px] font-semibold text-[#cf4a1c]">
                        This device
                      </span>
                    )}
                  </p>
                  <p className="mt-1 truncate text-xs text-[#6f6975]">
                    {place || "Unknown location"} · Active{" "}
                    {format(item.lastActiveAt)}
                  </p>
                </div>
                {!isCurrent && (
                  <button
                    type="button"
                    onClick={() => void revoke(item)}
                    disabled={busyId === item.id}
                    className="cursor-pointer text-xs font-semibold text-red-600 hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busyId === item.id ? "Signing out..." : "Sign out"}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

export function AccountPanel({ kind }: { kind: "security" | "notifications" }) {
  if (kind === "security")
    return (
      <div className="grid gap-5">
        <PasswordSection />
        <TwoFactorSection />
        <ActiveSessionsSection />
        <DeleteAccount role="freelancer" />
      </div>
    );

  return (
    <Panel
      title="Notifications"
      description="What CoverPro emails you about."
    >
      <p className="p-5 text-sm leading-6 text-[#6f6975] sm:p-6">
        We email you about bookings, contracts, payments, disputes, your account and unread
        messages, as these often need a reply in time. Everything also appears in your notification
        bell.
      </p>
    </Panel>
  );
}
