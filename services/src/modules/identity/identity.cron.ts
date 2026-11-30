import cron from "node-cron";
import { env } from "../../config/env.js";
import { logger } from "../../config/logger.js";
import { refreshPendingVerifications } from "./identity.service.js";

export const startIdentityCron = () => {
  if (!env.verifyNow.apiKey) {
    console.log(
      env.identityRequired
        ? "[identity] VERIFYNOW_API_KEY is not set: pros can't be verified, so none can publish."
        : "[identity] VERIFYNOW_API_KEY is not set: identity checks are off.",
    );
    return;
  }
  cron.schedule(
    "*/5 * * * *",
    async () => {
      try {
        await refreshPendingVerifications();
      } catch (error) {
        console.error("[identity] Run failed:", error);
        await logger.error({
          message: "Scheduled task failed",
          eventName: "task.failed",
          attributes: {
            "task.name": "identity-refresh",
            "error.type": error instanceof Error ? error.name : "UnknownError",
          },
        });
      }
    },
    { name: "identity-refresh", noOverlap: true },
  );
  console.log(`[identity] VerifyNow checks on (${env.verifyNow.mode}).`);
};
