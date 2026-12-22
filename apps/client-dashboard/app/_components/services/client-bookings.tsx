"use client";

import { useAuth } from "@clerk/nextjs";
import { Icon } from "@iconify/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import Link from "next/link";
import { useState } from "react";
import { PaymentReturnBanner, rememberCheckout } from "./payment-return";
import { rand } from "./profile-services";

/** TradeSafe's limit per payment for Card and SnapScan (the whole booking is one payment). */
const CARD_MAX_PAYMENT = 25_000;

type BookingStatus ="REQUESTED" | "ACCEPTED" | "DECLINED" | "CANCELLED" | "PAID";

type ClientBooking = {
  id: string;
  title: string;
  price: number;
  milestones: { title: string; amount: number; days: number }[];
  note: string | null;
  preferredStart: string | null;
  status: BookingStatus;
  declineReason: string | null;
  conversationId: string | null;
  contractId: string | null;
  createdAt: string;
  pro: {
    type: "Freelancer" | "Agency";
    profileId: string;
    name: string;
    avatarUrl: string | null;
    verified: boolean;
  } | null;
};

const badges: Record<BookingStatus, { label: string; className: string }> = {
  REQUESTED: { label: "Waiting for pro", className: "bg-[#fdf3dc] text-[#8a6214]" },
  ACCEPTED: { label: "Accepted – chat open", className: "bg-[#e8f3ea] text-[#3f7a4d]" },
  DECLINED: { label: "Declined", className: "bg-[#f1ede6] text-[#6f6975]" },
  CANCELLED: { label: "Cancelled", className: "bg-[#f1ede6] text-[#6f6975]" },
  PAID: { label: "Paid – contract active", className: "bg-[#e3eefb] text-[#2f5f93]" },
};

export function ClientBookings() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const { data: bookings = [], isLoading } = useQuery<ClientBooking[]>({
    queryKey: ["client-bookings"],
    queryFn: async () => {
      const token = await getToken();
      const response = await fetch(`${process.env.NEXT_PUBLIC_SERVER_URI}/bookings?role=client`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      return result.data;
    },
  });

  const pay = async (booking: ClientBooking) => {
    if (busyId) return;
    setBusyId(booking.id);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/bookings/${booking.id}/checkout?role=client`,
        { method: "POST", headers: { Authorization: `Bearer ${token}` } },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      rememberCheckout(booking.id);
      window.location.assign(result.data.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout could not start.");
      setBusyId(null);
    }
  };

  const cancel = async (booking: ClientBooking) => {
    if (busyId || !window.confirm(`Cancel your request for “${booking.title}”?`)) return;
    setBusyId(booking.id);
    setError("");
    try {
      const token = await getToken();
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_SERVER_URI}/bookings/${booking.id}/cancel?role=client`,
        { method: "POST", headers: { Authorization: `Bearer ${token}` } },
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      await queryClient.invalidateQueries({ queryKey: ["client-bookings"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "The request could not be cancelled.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <PaymentReturnBanner />
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs tracking-[0.08em] text-[#b8401a] font-mono uppercase">Hiring</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-.045em] sm:text-4xl">My bookings</h1>
          <p className="mt-2 text-sm text-[#6f6975]">
            Services you&apos;ve requested. Once a pro accepts, chat with them to agree on the details.
          </p>
        </div>
        <Link
          href="/talent"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#1b1522] px-5 text-sm font-semibold text-white"
        >
          <Icon icon="solar:magnifer-linear" width="18" />
          Find pros
        </Link>
      </div>

      {error && <p className="mt-5 text-sm text-[#a65050]">{error}</p>}

      <div className="mt-6 grid gap-4">
        {isLoading && (
          <div className="animate-pulse rounded-2xl border border-black/8 bg-white p-6">
            <div className="h-5 w-40 rounded bg-[#e6e1d9]" />
            <div className="mt-4 h-4 w-64 rounded bg-[#e6e1d9]" />
          </div>
        )}

        {!isLoading && !bookings.length && (
          <div className="rounded-2xl border border-black/8 bg-white px-6 py-16 text-center">
            <Icon icon="solar:calendar-linear" width="34" className="mx-auto text-[#6f6975]" />
            <h2 className="mt-4 font-semibold">No bookings yet</h2>
            <p className="mt-2 text-sm text-[#6f6975]">
              Browse pros, open a profile, and request one of their services.
            </p>
          </div>
        )}

        {bookings.map((booking) => {
          const badge = badges[booking.status] ?? badges.REQUESTED;
          const profileHref = booking.pro
            ? booking.pro.type === "Agency"
              ? `/agency/${booking.pro.profileId}`
              : `/talent/${booking.pro.profileId}`
            : null;
          return (
            <article key={booking.id} className="rounded-2xl border border-black/8 bg-white p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold">{booking.title}</h2>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#6f6975]">
                    {profileHref ? (
                      <Link href={profileHref} className="font-semibold text-[#2f2838] hover:underline">
                        {booking.pro?.name}
                      </Link>
                    ) : (
                      "Pro"
                    )}{" "}
                    · {rand(booking.price)} · requested{" "}
                    {formatDistanceToNow(new Date(booking.createdAt), { addSuffix: true })}
                  </p>
                  {booking.note && (
                    <p className="mt-2 line-clamp-2 text-xs leading-5 break-words text-[#6b6763]">
                      Your note: {booking.note}
                    </p>
                  )}
                  {booking.status === "DECLINED" && booking.declineReason && (
                    <p className="mt-3 rounded-xl bg-[#faf7f2] px-4 py-3 text-sm text-[#5f5b57]">
                      “{booking.declineReason}”
                    </p>
                  )}
                  {booking.status === "ACCEPTED" && (
                    <p className="mt-3 flex gap-2 text-xs leading-5 text-[#6b6763]">
                      <Icon icon="solar:shield-check-linear" width="16" className="mt-0.5 shrink-0 text-[#cf4a1c]" />
                      Agree on the details in the chat, then pay {rand(booking.price)} into
                      TradeSafe escrow. The pro is paid per milestone, only when you approve it.
                    </p>
                  )}
                  {booking.status === "ACCEPTED" && booking.price > CARD_MAX_PAYMENT && (
                    <p className="mt-2 flex gap-2 text-xs leading-5 text-[#6b6763]">
                      <Icon icon="solar:info-circle-linear" width="16" className="mt-0.5 shrink-0" />
                      Card and SnapScan payments go up to {rand(CARD_MAX_PAYMENT)}, so TradeSafe
                      won&apos;t offer them for this booking. You can pay by EFT or Ozow instead.
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 gap-2">
                  {booking.status === "PAID" && booking.contractId && (
                    <Link
                      href={`/contracts?contractId=${booking.contractId}`}
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/10 px-4 text-xs font-semibold hover:bg-black/3"
                    >
                      View contract
                    </Link>
                  )}
                  {(booking.status === "REQUESTED" || booking.status === "ACCEPTED") && (
                    <button
                      type="button"
                      disabled={busyId === booking.id}
                      onClick={() => void cancel(booking)}
                      className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold hover:bg-black/3 disabled:opacity-50"
                    >
                      Cancel request
                    </button>
                  )}
                  {(booking.status === "ACCEPTED" || booking.status === "PAID") &&
                    booking.conversationId && (
                      <Link
                        href={`/messages?conversationId=${booking.conversationId}`}
                        className="inline-flex h-10 items-center gap-1.5 rounded-full border border-black/10 px-4 text-xs font-semibold hover:bg-black/3"
                      >
                        <Icon icon="solar:chat-round-dots-linear" width="16" />
                        Chat
                      </Link>
                    )}
                  {booking.status === "ACCEPTED" && (
                    <button
                      type="button"
                      disabled={busyId === booking.id}
                      onClick={() => void pay(booking)}
                      className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      <Icon icon="solar:lock-keyhole-linear" width="16" />
                      {busyId === booking.id ? "Opening checkout…" : `Pay ${rand(booking.price)} into escrow`}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
