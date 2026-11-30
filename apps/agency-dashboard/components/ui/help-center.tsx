"use client";

import { useState } from "react";
import { CircleHelp, Mail, Plus, Search } from "lucide-react";
import {
  Card,
  CardHead,
  DashboardSurface,
  Empty,
  Segments,
} from "@/components/ui/dashboard-kit";
import { SupportForm } from "@/components/ui/support-form";
import type { DashboardRole } from "@/lib/dashboard-data";

type Topic = "Escrow" | "Bookings" | "Payments" | "Dashboard";
type Audience = "client" | "pro";

const FAQ: { topic: Topic; for?: Audience; q: string; a: string }[] = [
  {
    topic: "Escrow",
    q: "What does “held in escrow” mean?",
    a: "The money has been paid in and is kept safely by TradeSafe. It is only released for a milestone once that milestone is approved.",
  },
  {
    topic: "Escrow",
    for: "client",
    q: "When is my money released?",
    a: "When you approve a milestone. TradeSafe then releases the payment to the pro within 1 day. If you don't respond within 7 days of work being submitted, the milestone is approved automatically.",
  },
  {
    topic: "Escrow",
    for: "pro",
    q: "When do I get paid?",
    a: "When the client approves your milestone, TradeSafe releases the payment within 1 day. If the client doesn't respond within 7 days of you submitting the work, it is approved automatically.",
  },
  {
    topic: "Escrow",
    for: "client",
    q: "Can I get my money back?",
    a: "You can request a cancellation from the contract. If the pro accepts, TradeSafe refunds what is still in escrow. If part of the contract has already been paid out, CoverPro arranges the rest with TradeSafe. If you can't agree, open a dispute on the contract.",
  },
  {
    topic: "Bookings",
    for: "client",
    q: "How do I book a service?",
    a: "Open a pro's profile, choose a service and send a request. Once they accept, pay into escrow and the project starts.",
  },
  {
    topic: "Bookings",
    for: "pro",
    q: "How do I get booked?",
    a: "Add a service with your price and milestones. Clients send you requests, which you can accept or decline under Bookings. The project starts once the client has paid into escrow.",
  },
  {
    topic: "Bookings",
    q: "What counts as a pending project?",
    a: "A booking that is waiting for a reply or a payment, or a contract that has not been accepted yet. It becomes active once the money is in escrow.",
  },
  {
    topic: "Payments",
    for: "pro",
    q: "What fee does CoverPro charge?",
    a: "10% of each milestone, taken when it is released. TradeSafe also deducts its own processing fee, which depends on how the client paid. Released amounts are shown after both; amounts still in escrow are estimates after the 10% only.",
  },
  {
    topic: "Payments",
    for: "pro",
    q: "Where is my money paid?",
    a: "To the bank account in your payout details. You need to add these before clients can pay you through escrow.",
  },
  {
    topic: "Payments",
    for: "client",
    q: "Do I pay the whole project upfront?",
    a: "Yes, the full amount goes into escrow when the project starts, and is released one milestone at a time as you approve the work.",
  },
  {
    topic: "Dashboard",
    q: "Why can't I drag a milestone on the board?",
    a: "Moving a milestone means submitting work or releasing money, so it only happens on the contract. Your own tasks can be dragged freely.",
  },
  {
    topic: "Dashboard",
    q: "Who can see my tasks?",
    a: "Only you. On a company account, everyone on the team shares one board.",
  },
];

export function HelpCenter({ role }: { role: Exclude<DashboardRole, "admin"> }) {
  const [topic, setTopic] = useState<Topic | "All">("All");
  const [search, setSearch] = useState("");
  const audience: Audience = role === "client" ? "client" : "pro";
  const words = search.trim().toLowerCase();
  const shown = FAQ.filter(
    (item) =>
      (!item.for || item.for === audience) &&
      (topic === "All" || item.topic === topic) &&
      (!words || `${item.q} ${item.a}`.toLowerCase().includes(words)),
  );
  return (
    <DashboardSurface title="Help center" subtitle="Answers about escrow, bookings, payments and your dashboard.">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segments<Topic | "All">
          label="Filter by topic"
          value={topic}
          onChange={setTopic}
          options={(["All", "Escrow", "Bookings", "Payments", "Dashboard"] as const).map((id) => ({ id, label: id }))}
        />
        <label className="flex h-11 w-full items-center gap-2 rounded-full bg-white px-4 shadow-[var(--cpd-shadow)] focus-within:outline-2 focus-within:outline-[var(--cpd-accent)] sm:w-60">
          <Search aria-hidden="true" className="h-4 w-4 text-[var(--cpd-muted)]" />
          <span className="sr-only">Search help</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search help"
            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
          />
        </label>
      </div>
      <div className="grid items-start gap-3 sm:gap-4 xl:grid-cols-3">
        <Card label="Questions" className="xl:col-span-2">
          {shown.length ? (
            <div className="divide-y divide-[var(--cpd-border)]">
              {shown.map((item) => (
                <details key={item.q} className="group py-1">
                  <summary className="cpd-focus flex cursor-pointer list-none items-center gap-3 rounded-lg py-3 text-[15px] font-medium [&::-webkit-details-marker]:hidden">
                    <span className="flex-1">{item.q}</span>
                    <Plus aria-hidden="true" className="h-5 w-5 flex-none text-[var(--cpd-text)] transition-transform duration-300 group-open:rotate-45" />
                  </summary>
                  <p className="max-w-[65ch] pb-4 text-sm leading-6 text-[var(--cpd-muted)]">{item.a}</p>
                </details>
              ))}
            </div>
          ) : (
            <Empty icon={CircleHelp}>No answers match. Try another word, or email us.</Empty>
          )}
        </Card>
        <section aria-label="Contact" className="cpd-swirl rounded-[20px] p-5 shadow-[var(--cpd-shadow)]">
          <CardHead title="Still stuck?" />
          <p className="mt-2 text-sm text-[#e6cfc2]">Send us the details and the name of your project.</p>
          <SupportForm role={audience === "client" ? "client" : "freelancer"} />
          <a
            href="mailto:hello@coverpro.co.za"
            className="cpd-focus mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-[#fdf3ed] px-5 text-[#8a3610]"
          >
            <Mail aria-hidden="true" className="h-[18px] w-[18px]" />
            <span className="text-sm font-semibold">hello@coverpro.co.za</span>
          </a>
        </section>
      </div>
    </DashboardSurface>
  );
}
