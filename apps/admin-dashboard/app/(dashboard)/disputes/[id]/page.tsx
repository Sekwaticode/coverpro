import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "../../../_components/admin-shell";
import { fetchAdmin } from "../../../_components/fetch-admin";
import { formatDate } from "../../../_components/format";
import { Badge, ErrorBanner } from "../../../_components/ui";
import { AskForm, ChargeFeeForm, ResolveForm, WaiveFeeButton } from "./case-actions";
import { CaseChat } from "./case-chat";
import { Files, Panel, Text } from "./case-ui";
import { ROLE, type DisputeCase } from "./types";

export const metadata: Metadata = { title: "Dispute" };

// Cents matter here, unlike in the overview tables.
const rand = (value: number) =>
  new Intl.NumberFormat("en-ZA", {
    style: "currency",
    currency: "ZAR",
    currencyDisplay: "narrowSymbol",
  }).format(value);

const day = (value: string) =>
  new Date(value).toLocaleDateString("en-ZA", { dateStyle: "medium", timeZone: "UTC" });

const readable = (value: string) =>
  value.charAt(0) + value.slice(1).toLowerCase().replaceAll("_", " ");

const MILESTONE = {
  COMPLETED: { label: "Approved", tone: "green" },
  ACTIVE: { label: "In progress", tone: "blue" },
  CANCELLED: { label: "Cancelled", tone: "gray" },
  PENDING: { label: "Not started", tone: "amber" },
} as const;

const STATUS_TONE = { OPEN: "red", RESOLVED: "green", WITHDRAWN: "gray" } as const;

export default async function DisputeCasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data, error } = await fetchAdmin<DisputeCase>(`/admin/disputes/${encodeURIComponent(id)}`);

  return (
    <>
      <Link href="/disputes" className="text-xs font-semibold text-[#cf4a1c] hover:underline">
        ← All disputes
      </Link>
      <div className="mt-4">
        <PageHeader
          eyebrow={data?.dispute.kind === "REFUND" ? "Refund case" : "Dispute"}
          title={data?.contract.title ?? "Dispute"}
          description="What was agreed, what was paid, the work, the chat and both sides' evidence."
        />
      </div>
      {error && <ErrorBanner message={error} />}
      {data && <Case data={data} />}
    </>
  );
}

function Case({ data }: { data: DisputeCase }) {
  const { dispute, contract, client, pro, payments, milestones, agreement, refundFee } = data;
  const open = dispute.status === "OPEN";

  return (
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="grid min-w-0 gap-5">
        <Panel title="What it's about">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#6f6975]">
            <Badge label={readable(dispute.status)} tone={STATUS_TONE[dispute.status]} />
            Opened by the {ROLE[dispute.openedByRole].toLowerCase()} · {formatDate(dispute.createdAt)}
          </div>
          <Text>{dispute.reason}</Text>
          {dispute.resolution && (
            <div className="mt-4 rounded-xl bg-[#f6f3ee] p-3">
              <p className="text-[11px] font-semibold text-[#6f6975]">
                Outcome{dispute.resolvedAt && ` · ${formatDate(dispute.resolvedAt)}`}
              </p>
              <Text>{dispute.resolution}</Text>
            </div>
          )}
        </Panel>

        <Panel title="Payments">
          <dl className="grid gap-3 sm:grid-cols-3">
            {[
              ["Paid into escrow", payments.funded],
              ["Approved for the pro", payments.released],
              ["Not yet approved", payments.inEscrow],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-[#faf7f2] p-3">
                <dt className="text-[11px] text-[#6f6975]">{label}</dt>
                <dd className="mt-1 text-lg font-semibold">{rand(value as number)}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-130 text-left text-xs">
              <thead className="text-[10px] tracking-[.06em] text-[#6f6975] uppercase">
                <tr>
                  <th className="py-2 pr-3">Milestone</th>
                  <th className="py-2 pr-3 text-right">Amount</th>
                  <th className="py-2 pr-3">Paid in</th>
                  <th className="py-2 pr-3">Approved</th>
                  <th className="py-2 pr-3 text-right">Pro gets</th>
                  <th className="py-2">TradeSafe says</th>
                </tr>
              </thead>
              <tbody>
                {milestones.map((item) => (
                  <tr key={item.id} className="border-t border-black/6">
                    <td className="py-2.5 pr-3 font-semibold">{item.title}</td>
                    <td className="py-2.5 pr-3 text-right whitespace-nowrap">{rand(item.amount)}</td>
                    <td className="py-2.5 pr-3">{formatDate(item.fundedAt)}</td>
                    <td className="py-2.5 pr-3">{formatDate(item.approvedAt)}</td>
                    <td className="py-2.5 pr-3 text-right whitespace-nowrap">
                      {item.proReceives === null ? "—" : rand(item.proReceives)}
                    </td>
                    <td className="py-2.5">
                      {item.tradesafeState ? readable(item.tradesafeState) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {contract.tradesafeTransactionId && (
            <p className="mt-3 text-[11px] break-all text-[#6f6975]">
              TradeSafe transaction {contract.tradesafeTransactionId}:{" "}
              {contract.tradesafeState
                ? readable(contract.tradesafeState)
                : "couldn't be checked just now. Reload to try again."}
              {dispute.tradesafeDisputed && " · also disputed on TradeSafe"}
            </p>
          )}
        </Panel>

        <Panel title="Agreement">
          {!agreement && (
            <p className="text-xs text-[#6f6975]">No booking or proposal is linked to this contract.</p>
          )}
          {agreement?.type === "BOOKING" && (
            <div className="grid gap-4 text-xs">
              <p>
                {rand(agreement.price)} · requested {formatDate(agreement.requestedAt)}
                {agreement.acceptedAt && ` · accepted ${formatDate(agreement.acceptedAt)}`}
                {agreement.preferredStart && ` · preferred start ${day(agreement.preferredStart)}`}
              </p>
              <div>
                <p className="font-semibold">Agreed milestones</p>
                <ol className="mt-1 list-decimal space-y-1 pl-5">
                  {agreement.milestones.map((item, index) => (
                    <li key={index}>
                      {item.title}: {rand(item.amount)}, {item.days} {item.days === 1 ? "day" : "days"}
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <p className="font-semibold">Client&apos;s note when booking</p>
                <Text>{agreement.clientNote ?? "None."}</Text>
              </div>
              {agreement.listing && (
                <details>
                  <summary className="cursor-pointer font-semibold">
                    Service description ({agreement.listing.deliveryDays} days)
                  </summary>
                  {agreement.listing.editedSinceBooking && (
                    <p className="mt-2 rounded-lg bg-[#f5f0de] px-3 py-2 text-[#82723f]">
                      The service was changed after this booking, so this may not be what the client
                      saw. The price and milestones above are the ones they booked.
                    </p>
                  )}
                  <Text>{agreement.listing.description}</Text>
                </details>
              )}
            </div>
          )}
          {agreement?.type === "JOB" && (
            <div className="grid gap-4 text-xs">
              <p>
                {agreement.jobTitle} · bid {rand(agreement.bidAmount)} · {agreement.duration}
              </p>
              <div>
                <p className="font-semibold">Job description</p>
                <Text>{agreement.jobDescription}</Text>
              </div>
              <div>
                <p className="font-semibold">Pro&apos;s proposal</p>
                <Text>{agreement.coverLetter}</Text>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Submitted work">
          <div className="grid gap-5">
            {milestones.map((item) => (
              <div key={item.id}>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold">{item.title}</span>
                  <Badge {...MILESTONE[item.status]} />
                  <span className="text-[#6f6975]">due {day(item.dueDate)}</span>
                </div>
                {!item.work.length && (
                  <p className="mt-1 text-xs text-[#6f6975]">No work submitted.</p>
                )}
                <ul className="mt-2 grid gap-2">
                  {item.work.map((event) => (
                    <li key={event.id} className="rounded-xl bg-[#f6f3ee] p-3 text-xs">
                      <p className="text-[11px] text-[#6f6975]">
                        <span className="font-semibold text-[#1b1522]">
                          {event.type === "SUBMITTED" ? "Work submitted" : "Client asked for changes"}
                        </span>{" "}
                        · {formatDate(event.createdAt)}
                      </p>
                      {event.message && <Text>{event.message}</Text>}
                      {event.deliveryLink && (
                        <a
                          href={event.deliveryLink}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-block font-semibold break-all text-[#cf4a1c] hover:underline"
                        >
                          {event.deliveryLink}
                        </a>
                      )}
                      <Files files={event.files} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Statements, evidence and notes">
          {!data.entries.length && (
            <p className="text-xs text-[#6f6975]">
              Nothing yet. Use “Ask for more” to request the finished work, photos or an explanation.
            </p>
          )}
          <ul className="grid gap-2">
            {data.entries.map((entry) => (
              <li
                key={entry.id}
                className={`rounded-xl p-3 text-xs ${
                  entry.kind === "NOTE"
                    ? "border border-dashed border-black/15"
                    : entry.authorRole === "ADMIN"
                      ? "bg-[#e8eef4]"
                      : "bg-[#f6f3ee]"
                }`}
              >
                <p className="text-[11px] text-[#6f6975]">
                  <span className="font-semibold text-[#1b1522]">
                    {entry.kind === "STATEMENT"
                      ? ROLE[entry.authorRole]
                      : entry.kind === "NOTE"
                        ? `Private note by ${entry.adminName ?? "an admin"}`
                        : `${entry.adminName ?? "An admin"} asked ${
                            entry.requestedFrom === "BOTH"
                              ? "both sides"
                              : `the ${ROLE[entry.requestedFrom ?? "PRO"].toLowerCase()}`
                          }`}
                  </span>{" "}
                  · {formatDate(entry.createdAt)}
                </p>
                <Text>{entry.body}</Text>
                <Files files={entry.files} />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Chat between them">
          <CaseChat disputeId={dispute.id} clientName={client.name} proName={pro.name} />
        </Panel>

        {(data.cancellationRequests.length > 0 || data.otherDisputes.length > 0) && (
          <Panel title="Earlier on this contract">
            <ul className="grid gap-3 text-xs">
              {data.cancellationRequests.map((item) => (
                <li key={item.id}>
                  <p className="text-[11px] text-[#6f6975]">
                    Cancellation request · {readable(item.status)} · {formatDate(item.createdAt)}
                  </p>
                  <Text>{item.reason}</Text>
                  {item.responseNote && <Text>Pro&apos;s answer: {item.responseNote}</Text>}
                </li>
              ))}
              {data.otherDisputes.map((item) => (
                <li key={item.id}>
                  <Link
                    href={`/disputes/${item.id}`}
                    className="text-[11px] font-semibold text-[#cf4a1c] hover:underline"
                  >
                    {item.kind === "REFUND" ? "Refund case" : "Dispute"} · {readable(item.status)} ·{" "}
                    {formatDate(item.createdAt)}
                  </Link>
                  <Text>{item.reason}</Text>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </div>

      <aside className="grid gap-5 lg:sticky lg:top-22 lg:max-h-[calc(100svh-7rem)] lg:overflow-y-auto">
        <Panel title="People">
          <dl className="grid gap-3 text-xs">
            {[
              { term: "Client", person: client },
              { term: pro.type === "Agency" ? "Agency" : "Pro", person: pro },
            ].map(({ term, person }) => (
              <div key={term}>
                <dt className="text-[11px] text-[#6f6975]">{term}</dt>
                <dd className="font-semibold">{person.name}</dd>
                {person.email && <dd className="break-all">{person.email}</dd>}
              </div>
            ))}
            <div>
              <dt className="text-[11px] text-[#6f6975]">Contract</dt>
              <dd>
                {readable(contract.status)} · {rand(contract.totalAmount)} · started{" "}
                {formatDate(contract.startedAt ?? contract.createdAt)}
              </dd>
            </div>
          </dl>
        </Panel>
        <Panel title={open ? "Ask for more" : "Add a note"}>
          <AskForm disputeId={dispute.id} open={open} />
        </Panel>
        {open && (
          <Panel title="Record the outcome">
            <ResolveForm disputeId={dispute.id} inEscrow={rand(payments.inEscrow)} />
          </Panel>
        )}
        {contract.status === "CANCELLED" && (
          <Panel title="Refund fee">
            {refundFee ? (
              <>
                <p className="text-xs leading-5">
                  {refundFee.waivedAt
                    ? `${rand(refundFee.amount)}, waived ${formatDate(refundFee.waivedAt)}. CoverPro covers it.`
                    : refundFee.payer === "PRO"
                      ? `The pro covers ${rand(refundFee.amount)}. It comes off their next bookings.`
                      : `The client covered ${rand(refundFee.amount)}. It was kept back from their refund.`}
                </p>
                {refundFee.payer === "PRO" && !refundFee.waivedAt && (
                  <WaiveFeeButton disputeId={dispute.id} />
                )}
              </>
            ) : (
              <ChargeFeeForm disputeId={dispute.id} />
            )}
          </Panel>
        )}
      </aside>
    </div>
  );
}
