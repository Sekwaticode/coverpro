"use client";

/**
 * After paying on TradeSafe's page, the client may be back before TradeSafe has told the
 * API, so their booking still looks unpaid. This remembers which booking went to checkout
 * and keeps re-checking it until it's paid, then opens its contract.
 */
import { useAuth } from "@clerk/nextjs";
import { Icon } from "@iconify/react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const KEY = "coverpro:awaiting-payment";
// TradeSafe usually confirms within seconds; the API's own check catches the rest within ~15 minutes.
const GIVE_UP_MS = 30 * 60 * 1000;
const FAST_MS = 3 * 60 * 1000;

type Awaiting = { bookingId: string; startedAt: number };
type BookingState = { id: string; status: string; contractId: string | null };

/** Call just before sending the client to TradeSafe's checkout. */
export const rememberCheckout = (bookingId: string) => {
  try {
    localStorage.setItem(KEY, JSON.stringify({ bookingId, startedAt: Date.now() }));
  } catch {
    // Private mode: the page just won't update by itself.
  }
};

const readAwaiting = (): Awaiting | null => {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as Awaiting | null;
    if (value && Date.now() - value.startedAt < GIVE_UP_MS) return value;
  } catch {
    // Unreadable: treat as nothing pending.
  }
  localStorage.removeItem(KEY);
  return null;
};

const forget = () => localStorage.removeItem(KEY);

export function PaymentReturnBanner() {
  const { getToken } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [awaiting, setAwaiting] = useState<Awaiting | null>(null);

  // localStorage only exists in the browser, so it's read after the first render.
  useEffect(() => {
    // The landing page's /payment/failure sends people here: there's no payment to wait for.
    if (new URLSearchParams(window.location.search).get("payment") === "failed") forget();
    setAwaiting(readAwaiting());
  }, []);

  const { data: bookings } = useQuery<BookingState[]>({
    queryKey: ["client-bookings"],
    enabled: Boolean(awaiting),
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
    refetchInterval: () => {
      if (!awaiting) return false;
      const age = Date.now() - awaiting.startedAt;
      return age < FAST_MS ? 4_000 : age < GIVE_UP_MS ? 30_000 : false;
    },
  });

  const booking = awaiting ? bookings?.find(({ id }) => id === awaiting.bookingId) : undefined;

  useEffect(() => {
    if (!awaiting || !bookings) return;
    if (!booking || booking.status === "CANCELLED" || booking.status === "DECLINED") {
      forget();
      setAwaiting(null);
      return;
    }
    if (booking.status !== "PAID") return;
    forget();
    setAwaiting(null);
    void queryClient.invalidateQueries({ queryKey: ["client-contracts"] });
    router.replace(booking.contractId ? `/contracts?contractId=${booking.contractId}` : "/contracts");
  }, [awaiting, booking, bookings, queryClient, router]);

  if (!awaiting) return null;

  return (
    <div
      role="status"
      className="mb-6 flex items-start gap-3 rounded-2xl border border-[#cfe0f2] bg-[#eef5fc] p-4 text-sm text-[#2f5f93]"
    >
      <span className="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-[#cfe0f2] border-t-[#2f5f93]" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Confirming your payment with TradeSafe…</p>
        <p className="mt-1 text-xs leading-5 text-[#4f7299]">
          If you completed the payment, your contract opens here by itself. It usually takes a few
          seconds, and can take up to 15 minutes.
        </p>
      </div>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={() => {
          forget();
          setAwaiting(null);
        }}
        className="cursor-pointer text-[#4f7299]"
      >
        <Icon icon="solar:close-circle-linear" width="20" />
      </button>
    </div>
  );
}
