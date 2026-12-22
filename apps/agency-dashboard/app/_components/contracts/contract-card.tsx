"use client";

import { Icon } from "../ui/icon";
import { contractStatusStyles } from "./contracts-data";
import type { AgencyContract } from "./types";

type ContractCardProps = {
  contract: AgencyContract;
  onView: (contract: AgencyContract) => void;
  onSubmit: (contract: AgencyContract) => void;
  onFinish: (contract: AgencyContract) => void;
};

export function ContractCard({
  contract,
  onView,
  onSubmit,
  onFinish,
}: ContractCardProps) {
  const pending = contract.status === "Pending";
  const awaiting = contract.status === "Awaiting feedback";
  const allMilestonesCompleted =
    contract.milestones.length > 0 &&
    contract.milestones.every((milestone) => milestone.status === "Paid");

  return (
    <article className="rounded-2xl border border-black/8 bg-white p-5 sm:p-6">
      <div className="flex flex-col justify-between gap-5 lg:flex-row">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${contractStatusStyles[contract.status]}`}
            >
              {contract.status}
            </span>
            <span className="text-xs text-[#6f6975]">
              Started {contract.started}
            </span>
          </div>
          <h2 className="mt-3 text-xl font-semibold tracking-[-0.025em]">
            {contract.title}
          </h2>
          <div className="mt-2 flex items-center gap-2 text-sm text-[#6f6975]">
            <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#f6e9e3] text-[10px] font-semibold text-[#d4581a]">
              {contract.clientAvatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={contract.clientAvatar}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                contract.clientInitials
              )}
            </span>
            <strong className="text-[#362e40]">{contract.client}</strong>
            {contract.clientLocation && (
              <>
                <span>·</span>
                <span>{contract.clientLocation}</span>
              </>
            )}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-5 lg:min-w-72">
          {[
            ["Contract", contract.totalBudget],
            ["Earned", contract.earned],
            ["In escrow", contract.escrow],
          ].map(([label, value]) => (
            <div key={label}>
              <p className="text-[11px] text-[#6f6975]">{label}</p>
              <p className="mt-1 text-sm font-semibold">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 rounded-xl bg-[#f6f3ee] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] tracking-wide text-[#75716c] font-mono uppercase">
              Current milestone
            </p>
            <p className="mt-1.5 text-sm font-semibold">
              {contract.currentMilestone}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="text-[11px] text-[#6f6975]">Next deadline</p>
            <p className="mt-1 text-sm font-semibold">
              {contract.nextDeadline}
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#e6e1d9]">
            <div
              className="h-full rounded-full bg-[#e8552a]"
              style={{ width: `${contract.progress}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-[#cf4a1c]">
            {contract.progress}%
          </span>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="inline-flex items-center gap-2 text-xs text-[#6f6975]">
          <Icon name={awaiting ? "clock" : "shield-check"} size={17} />
          {pending
            ? "This earlier offer can no longer be accepted"
            : awaiting
              ? "Work submitted — awaiting client review"
              : `${contract.escrow} funded for this milestone`}
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onView(contract)}
            className="h-10 cursor-pointer rounded-full border border-black/10 px-4 text-xs font-semibold hover:bg-black/3"
          >
            View contract
          </button>
          {pending ? null : !awaiting &&
            contract.status !== "Completed" &&
            contract.currentMilestoneId ? (
            <button
              type="button"
              onClick={() => onSubmit(contract)}
              className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white hover:bg-[#362e40]"
            >
              Submit work
            </button>
          ) : contract.status === "Active" && allMilestonesCompleted ? (
            <button
              type="button"
              onClick={() => onFinish(contract)}
              className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white"
            >
              Finish contract
            </button>
          ) : contract.status === "Completed" &&
            !contract.reviewedByCurrentUser ? (
            <button
              type="button"
              onClick={() => onFinish(contract)}
              className="h-10 cursor-pointer rounded-full bg-[#1b1522] px-4 text-xs font-semibold text-white"
            >
              Give review
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
