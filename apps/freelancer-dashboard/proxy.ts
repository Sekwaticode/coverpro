import { clerkMiddleware } from "@clerk/nextjs/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

interface MeResponse {
  success: boolean;
  data?: {
    role: "client" | "freelancer";
    accountExists: boolean;
    isOnboarded: boolean;
  };
}

/** Sends people who can't use this dashboard somewhere that explains why. */
const redirectToLanding = (path: string) =>
  NextResponse.redirect(
    new URL(
      path,
      process.env.NEXT_PUBLIC_LANDING_PAGE ?? "http://localhost:3000",
    ),
  );

const reasonFor = (status: number) =>
  status === 401 ? "/login" : `/error?reason=${status === 403 ? "account_suspended" : "service_unavailable"}`;

export default clerkMiddleware(async (auth, request) => {
  if (request.nextUrl.pathname === "/api/me") {
    return NextResponse.next();
  }

  const { userId, getToken } = await auth();
  if (!userId) {
    return redirectToLanding("/login");
  }

  try {
    const token = await getToken();
    if (!token) return redirectToLanding("/login");

    // Straight to the API: behind an HTTPS proxy or tunnel, request.url isn't reachable from here.
    const meResponse = await fetch(
      `${process.env.NEXT_PUBLIC_SERVER_URI}/auth/status?role=freelancer`,
      { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
    );

    if (!meResponse.ok) {
      console.error(
        `The account check returned ${meResponse.status} for userId ${userId}.`,
        await meResponse.text().catch(() => "<unreadable>"),
      );
      return redirectToLanding(reasonFor(meResponse.status));
    }

    const account = (await meResponse.json()) as MeResponse;
    if (
      !account.success ||
      !account.data?.accountExists ||
      account.data.role !== "freelancer"
    ) {
      console.error(
        `The account check rejected userId ${userId}.`,
        JSON.stringify(account),
      );
      return redirectToLanding("/error?reason=wrong_dashboard");
    }

    // The profile can't be saved without payout details, so new pros need both pages.
    const isOnboardingPage = ["/profile/edit", "/payout-details"].includes(
      request.nextUrl.pathname,
    );

    if (!account.data.isOnboarded) {
      if (isOnboardingPage) {
        return NextResponse.next();
      }

      return NextResponse.redirect(new URL("/profile/edit", request.url));
    }

    return NextResponse.next();
  } catch (error) {
    console.error("Freelancer account status check failed.", error);
    return redirectToLanding("/error?reason=service_unavailable");
  }
});

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
