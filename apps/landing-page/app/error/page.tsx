import Link from "next/link";
import { LogOutLink } from "./log-out-link";
import React from "react";

const errorMessages: Record<string, string> = {
  missing_signup_details:
    "Your signup link is incomplete. Please start the signup process again.",
  invalid_role: "The selected account type is not supported.",
  authentication_unavailable:
    "Authentication is temporarily unavailable. Please try again shortly.",
  role_mismatch:
    "The account type does not match your signup session. Please start again.",
  backend_signup_failed:
    "We authenticated your account but could not finish setting it up.",
  invalid_or_expired_token:
    "Your authentication session is invalid or has expired. Please sign up again.",
  role_conflict:
    "This email already has a CoverPro account of the other type. Sign in with that account, or use a different email.",
  account_suspended:
    "This account is suspended. Check your email for the reason, or write to hello@coverpro.co.za.",
  wrong_dashboard: "That page is for a different type of account. Log in to go to yours.",
  session_not_shared:
    "You're logged in, but your dashboard couldn't see it. Log out, then log in again from this same address.",
  service_unavailable:
    "CoverPro can't be reached right now. Please try again in a minute.",
  account_not_registered:
    "We couldn't find an account for that sign-in. If you're new here, please sign up first.",
};

interface ErrorPageProps {
  searchParams: Promise<{ reason?: string }>;
}

const Page = async ({ searchParams }: ErrorPageProps) => {
  const { reason } = await searchParams;
  const message = errorMessages[reason ?? ""] ?? "Something went wrong. Please try again.";
  const signUpProblem =
    reason === "missing_signup_details" ||
    reason === "invalid_role" ||
    reason === "account_not_registered";
  const title = signUpProblem ? "We couldn’t finish signup" : "We couldn’t log you in";

  return (
    <main className="grid min-h-screen place-items-center bg-[#fdfaf9] px-6">
      <section className="w-full max-w-md rounded-3xl border border-black/8 bg-white p-8 text-center shadow-[0_24px_70px_rgba(38,32,29,0.08)]">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#fff0ee] text-xl text-[#a04f47]">
          !
        </span>
        <h1 className="mt-6 text-3xl font-semibold tracking-tight text-[#1b1522]">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#6f6975]">{message}</p>
        <Link
          href={signUpProblem ? "/signup" : "/login"}
          className="mt-7 inline-flex h-12 w-full items-center justify-center rounded-full bg-[#1b1522] text-sm font-semibold text-white! transition hover:bg-[#362e40]"
        >
          {signUpProblem ? "Return to signup" : "Back to log in"}
        </Link>
        {reason !== "service_unavailable" && <LogOutLink />}
      </section>
    </main>
  );
};

export default Page;
