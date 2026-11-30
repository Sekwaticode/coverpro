import cron from "node-cron";
import { logger } from "../../config/logger.js";
import { purgeOldEmails, sendQueuedEmails } from "./email.service.js";
import { queueUnreadMessageEmails } from "./notification-emails.js";

const schedule = (expression: string, name: string, task: () => Promise<unknown>) => {
  cron.schedule(
    expression,
    async () => {
      try {
        await task();
      } catch (error) {
        console.error(`[${name}] Run failed:`, error);
        await logger.error({
          message: "Scheduled task failed",
          eventName: "task.failed",
          attributes: {
            "task.name": name,
            "error.type": error instanceof Error ? error.name : "UnknownError",
          },
        });
      }
    },
    { name, noOverlap: true },
  );
};

export const startEmailCron = () => {
  schedule("*/20 * * * * *", "email-send", sendQueuedEmails);
  schedule("*/5 * * * *", "email-unread-messages", queueUnreadMessageEmails);
  schedule("30 3 * * *", "email-purge", purgeOldEmails);
  console.log("[email] Outbox, unread-message and purge jobs scheduled.");
};
