/**
 * Safety net for missed or failed TradeSafe callbacks: re-checks every open escrow with
 * TradeSafe and handles it exactly as the callback would (both are safe to repeat).
 */
import cron from "node-cron";
import { and, asc, eq, gt, inArray, isNull, lt, notInArray, or } from "drizzle-orm";
import { logger } from "../../config/logger.js";
import { db } from "../../database/client.js";
import { tradesafe_transactions } from "../../database/schema.js";
import { CLOSED_STATES, FUNDED_STATES, getTradeSafeTransaction } from "./tradesafe.api.js";
import {
  callbackFingerprint,
  handleTradeSafeTransactionUpdate,
  markCallbackProcessed,
  wasCallbackProcessed,
} from "./tradesafe.service.js";

const CRON_EXPRESSION = "*/5 * * * *";
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const RECENT_MS = 3 * DAY_MS;
const BATCH = 50;

const DONE_STATES = [...CLOSED_STATES, "FUNDS_RELEASED"];

/** Recent escrows, and paid ones without a contract, every 10 minutes; older ones 6-hourly. */
const findDue = async (now: number) =>
  (await db
    .select({ id: tradesafe_transactions.id, transactionId: tradesafe_transactions.transaction_id })
    .from(tradesafe_transactions)
    .where(
      and(
        notInArray(tradesafe_transactions.state, DONE_STATES),
        or(
          lt(tradesafe_transactions.updated_at, new Date(now - DAY_MS / 4)),
          and(
            lt(tradesafe_transactions.updated_at, new Date(now - 10 * MINUTE_MS)),
            or(
              gt(tradesafe_transactions.created_at, new Date(now - RECENT_MS)),
              and(
                inArray(tradesafe_transactions.state, [...FUNDED_STATES]),
                isNull(tradesafe_transactions.contract_id),
              ),
            ),
          ),
        ),
      ),
    )
    .orderBy(asc(tradesafe_transactions.updated_at))
    .limit(BATCH)) as { id: string; transactionId: string }[];

export const reconcileTradeSafe = async () => {
  const due = await findDue(Date.now());
  let recovered = 0;
  let failed = 0;

  for (const { id, transactionId } of due) {
    // Moves it to the back of the queue, so one that keeps failing can't block the rest.
    await db
      .update(tradesafe_transactions)
      .set({ updated_at: new Date() })
      .where(eq(tradesafe_transactions.id, id));
    try {
      const transaction = await getTradeSafeTransaction(transactionId);
      const fingerprint = callbackFingerprint(transaction);
      if (await wasCallbackProcessed(transactionId, fingerprint)) continue;
      await handleTradeSafeTransactionUpdate(transaction);
      await markCallbackProcessed(transactionId, fingerprint);
      recovered += 1;
    } catch (error) {
      failed += 1;
      await logger.error({
        message: "TradeSafe reconciliation failed",
        eventName: "tradesafe.reconcile.failed",
        attributes: {
          "tradesafe.transaction_id": transactionId,
          "error.message": error instanceof Error ? error.message : String(error),
        },
      });
    }
  }

  if (recovered || failed) {
    await logger.info({
      message: "TradeSafe reconciliation run",
      eventName: "tradesafe.reconcile.run",
      attributes: { "task.checked": due.length, "task.updated": recovered, "task.failed": failed },
    });
  }
  return { checked: due.length, recovered, failed };
};

export const startReconcileCron = () => {
  cron.schedule(
    CRON_EXPRESSION,
    async () => {
      try {
        await reconcileTradeSafe();
      } catch (error) {
        console.error("[tradesafe-reconcile] Run threw unexpectedly:", error);
        await logger.error({
          message: "Scheduled task failed",
          eventName: "task.failed",
          attributes: {
            "task.name": "tradesafe-reconcile",
            "error.type": error instanceof Error ? error.name : "UnknownError",
          },
        });
      }
    },
    { name: "tradesafe-reconcile", noOverlap: true },
  );
  console.log(`[tradesafe-reconcile] Scheduled (${CRON_EXPRESSION}).`);
};
