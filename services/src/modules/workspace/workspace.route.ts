import { Router, type Request, type RequestHandler } from "express";
import { isAuthenticated } from "../../middleware/auth.middleware.js";
import { ApiError } from "../../utils/api-error.js";
import { asyncHandler } from "../../utils/async-handler.js";
import type { DashboardScope } from "../dashboard/dashboard.service.js";
import { requireClientAuth, resolveProOwner } from "../listings/listings.owner.js";
import { ANALYTICS_RANGES, getAnalytics, type AnalyticsRange } from "./analytics.service.js";
import { createTask, deleteTask, getBoard, updateTask } from "./board.service.js";
import { getCalendar } from "./calendar.service.js";
import { getPeople } from "./people.service.js";

type ResolveScope = (request: Request) => Promise<DashboardScope> | DashboardScope;

/** Clients get their own workspace; pros theirs, or their agency's with `scope=agency`. */
const resolveUserScope: ResolveScope = async (request) => {
  if (request.auth?.role === "client") {
    return { role: "client", clientId: requireClientAuth(request).userId };
  }
  const owner = await resolveProOwner(request);
  return "agencyId" in owner
    ? { role: "agency", agencyId: owner.agencyId }
    : { role: "pro", freelancerId: owner.freelancerId };
};

const taskBody = (request: Request): Record<string, unknown> => {
  const body: unknown = request.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError(400, "Task details are required.");
  }
  return body as Record<string, unknown>;
};

/** Board, calendar, analytics and people for whoever `resolveScope` says is asking. */
export const createWorkspaceRouter = (resolveScope: ResolveScope) => {
  const router = Router();
  const handle = (
    status: number,
    action: (scope: DashboardScope, request: Request) => Promise<unknown>,
  ): RequestHandler =>
    asyncHandler(async (request, response) => {
      const data = await action(await resolveScope(request), request);
      response.status(status).json({ success: true, message: "OK", data: data ?? null });
    });

  router.get("/board", handle(200, (scope) => getBoard(scope)));
  router.post("/tasks", handle(201, (scope, request) => createTask(scope, taskBody(request))));
  router.patch(
    "/tasks/:id",
    handle(200, (scope, request) => updateTask(scope, request.params.id, taskBody(request))),
  );
  router.delete("/tasks/:id", handle(200, (scope, request) => deleteTask(scope, request.params.id)));
  router.get(
    "/calendar",
    handle(200, (scope, request) => getCalendar(scope, request.query.from, request.query.to)),
  );
  router.get(
    "/analytics",
    handle(200, (scope, request) => {
      const days = Number(request.query.days ?? 90);
      if (!ANALYTICS_RANGES.includes(days as AnalyticsRange)) {
        throw new ApiError(400, "That date range is not supported.");
      }
      return getAnalytics(scope, days as AnalyticsRange);
    }),
  );
  router.get("/people", handle(200, (scope) => getPeople(scope)));
  return router;
};

export const workspaceRouter = Router();
workspaceRouter.use(isAuthenticated, createWorkspaceRouter(resolveUserScope));
