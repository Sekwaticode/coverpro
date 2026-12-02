"use client";

import Link from "next/link";
import { SubmitEvent, useEffect, useState } from "react";
import { finishSignIn } from "@/lib/finish-sign-in";
import styles from "../signup/signup.module.css";
import { useAuth, useClerk, useSignIn, useUser } from "@clerk/nextjs";
import { useSignIn as useLegacySignIn } from "@clerk/nextjs/legacy";

export function LoginForm() {
  const { signIn, fetchStatus } = useSignIn();
  const { signIn: redirectSignIn } = useLegacySignIn();
  const { getToken, signOut } = useAuth();
  const { user } = useUser();
  const { buildUrlWithAuth } = useClerk();

  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState("");
  const [isError, setIsError] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");

  const isLoading = fetchStatus === "fetching";

  async function finalizeSignIn() {
    const { error } = await signIn!.finalize({
      navigate: async ({ session }) => {
        await finishSignIn({
          role: session?.user?.unsafeMetadata?.role,
          getToken: () => session.getToken(),
          buildUrlWithAuth,
        });
      },
    });
    if (error) throw error;
  }

  useEffect(() => {
    if (!user) return;
    void (async () => {
      if (typeof user.unsafeMetadata.role !== "string") {
        // Stale session for an account that never finished CoverPro signup:
        // sign it out instead of bouncing to the error page on every visit.
        await signOut();
        setIsError(true);
        setStatus("That account isn't set up on CoverPro yet. Please sign up first.");
        return;
      }
      await finishSignIn({
        role: user.unsafeMetadata.role,
        getToken,
        buildUrlWithAuth,
        automatic: true,
      });
    })();
  }, [buildUrlWithAuth, getToken, signOut, user]);

  // Back can restore this page as it was left, without running the effect above again.
  useEffect(() => {
    const resume = (event: PageTransitionEvent) => {
      if (!event.persisted || typeof user?.unsafeMetadata.role !== "string") return;
      void finishSignIn({ role: user.unsafeMetadata.role, getToken, buildUrlWithAuth });
    };
    window.addEventListener("pageshow", resume);
    return () => window.removeEventListener("pageshow", resume);
  }, [buildUrlWithAuth, getToken, user]);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    setIsError(false);

    if (!signIn) {
      setIsError(true);
      setStatus("Authentication is still loading.");
      return;
    }

    // Clerk refuses a second sign-in, so carry on with the session there already is.
    if (typeof user?.unsafeMetadata.role === "string") {
      setStatus("You're already signed in. Opening your dashboard...");
      await finishSignIn({ role: user.unsafeMetadata.role, getToken, buildUrlWithAuth });
      return;
    }

    const formData = new FormData(event.currentTarget);

    try {
      const { error } = await signIn.password({
        emailAddress: String(formData.get("email") ?? "").trim(),
        password: String(formData.get("password") ?? ""),
      });

      if (error) throw error;
      if (signIn.status === "complete") {
        await finalizeSignIn();
        return;
      }

      const canVerifyByEmail = signIn.supportedSecondFactors.some(
        (factor) => factor.strategy === "email_code",
      );

      if (
        signIn.status === "needs_second_factor" ||
        (signIn.status === "needs_client_trust" && canVerifyByEmail)
      ) {
        const { error: codeError } = await signIn.mfa.sendEmailCode();
        if (codeError) throw codeError;
        setIsVerifying(true);
        setStatus("We sent a verification code to your email.");
        return;
      }
      throw new Error(
        "This account requires a verification method that is not available here.",
      );
    } catch (error) {
      setIsError(true);
      setStatus(
        error instanceof Error
          ? error.message
          : "We could not log you in. Please check your credentials.",
      );
    }
  }

  async function handleSocialLogin(provider: "Google" | "GitHub") {
    setStatus("");
    setIsError(false);
    const socialSignIn = redirectSignIn;
    if (!socialSignIn) {
      setIsError(true);
      setStatus("Authentication is still loading. Please try again.");
      return;
    }

    try {
      await socialSignIn.authenticateWithRedirect({
        strategy: provider === "Google" ? "oauth_google" : "oauth_github",
        redirectUrl: "/sso-callback",
        redirectUrlComplete: "/login",
      });
    } catch (error) {
      setIsError(true);
      setStatus(
        error instanceof Error
          ? error.message
          : error && typeof error === "object" && "message" in error
            ? String(error.message)
            : `${provider} login could not be started.`,
      );
    }
  }

  async function handleVerification(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("");
    setIsError(false);

    try {
      const { error } = await signIn!.mfa.verifyEmailCode({
        code: verificationCode,
      });
      if (error) throw error;
      if (signIn!.status !== "complete") {
        throw new Error("The verification could not be completed.");
      }
      await finalizeSignIn();
    } catch (error) {
      setIsError(true);
      setStatus(
        error instanceof Error ? error.message : "Invalid verification code.",
      );
    }
  }

  if (isVerifying) {
    return (
      <div className="w-full max-w-md text-left">
        <div className="text-center">
          <span className="inline-flex rounded-full bg-[#fce9de] px-3 py-1.5 text-xs font-semibold text-[#d85a1b]">
            Security check
          </span>
          <h1 className={`${styles.formTitle} mt-4 text-[#191816]`}>
            Verify your login
          </h1>
          <p className="mt-3 text-sm text-[#76736f]">
            Enter the code sent to your email.
          </p>
        </div>
        <form method="post" onSubmit={handleVerification} className="mt-8 space-y-5">
          <input
            value={verificationCode}
            onChange={(event) => setVerificationCode(event.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            className="h-12 w-full rounded-xl border border-black/13 bg-white px-4 text-center text-lg tracking-[0.3em] outline-none focus:border-[#e67137]"
            placeholder="000000"
          />
          <button
            disabled={isLoading}
            className="h-12 w-full cursor-pointer rounded-xl bg-[#272624] text-sm font-semibold text-white disabled:opacity-60"
          >
            {isLoading ? "Verifying..." : "Verify and log in"}
          </button>
          {status && (
            <p
              role="status"
              className={`rounded-xl px-4 py-3 text-center text-xs font-medium ${isError ? "bg-[#fff0ee] text-[#914d45]" : "bg-[#fbede5] text-[#c25018]"}`}
            >
              {status}
            </p>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md text-left">
      <div className="text-center">
        <span className="inline-flex rounded-full bg-[#fce9de] px-3 py-1.5 text-xs font-semibold text-[#d85a1b]">
          Welcome back
        </span>
        <h1
          className={`${styles.formTitle} mt-4 whitespace-nowrap text-[#191816] text-[clamp(1.65rem,5vw,2.25rem)]!`}
        >
          Log in to CoverPro
        </h1>
        <p className="mx-auto mt-3 max-w-sm text-sm leading-6 text-[#76736f]">
          Continue to your projects, conversations, and opportunities.
        </p>
      </div>

      <form method="post" className="mt-8 space-y-5" onSubmit={handleSubmit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => handleSocialLogin("Google")}
            className="flex h-12 cursor-pointer items-center justify-center gap-3 rounded-xl border border-black/13 bg-white px-4 text-sm font-semibold text-[#33312f] transition hover:border-black/20 hover:bg-[#fcf7f4] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#d7591b]"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M21.6 12.23c0-.71-.06-1.4-.18-2.06H12v3.9h5.38a4.6 4.6 0 0 1-2 3.02v2.53h3.24c1.9-1.75 2.98-4.33 2.98-7.39Z"
              />
              <path
                fill="#34A853"
                d="M12 22c2.7 0 4.98-.9 6.64-2.43l-3.24-2.52c-.9.6-2.05.96-3.4.96-2.61 0-4.82-1.76-5.61-4.13H3.05v2.6A10 10 0 0 0 12 22Z"
              />
              <path
                fill="#FBBC05"
                d="M6.39 13.88A6 6 0 0 1 6.07 12c0-.65.11-1.29.32-1.88v-2.6H3.05A10 10 0 0 0 2 12c0 1.61.39 3.14 1.05 4.48l3.34-2.6Z"
              />
              <path
                fill="#EA4335"
                d="M12 5.99c1.47 0 2.79.5 3.83 1.5l2.88-2.88A9.65 9.65 0 0 0 12 2a10 10 0 0 0-8.95 5.52l3.34 2.6C7.18 7.75 9.39 5.99 12 5.99Z"
              />
            </svg>
            Google
          </button>

          <button
            type="button"
            onClick={() => handleSocialLogin("GitHub")}
            className="flex h-12 cursor-pointer items-center justify-center gap-3 rounded-xl border border-black/13 bg-white px-4 text-sm font-semibold text-[#33312f] transition hover:border-black/20 hover:bg-[#fcf7f4] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#d7591b]"
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49 0-.24-.01-1.05-.01-1.91-2.78.62-3.37-1.21-3.37-1.21-.46-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.06 1.53 1.06.9 1.57 2.34 1.12 2.91.85.09-.66.35-1.12.63-1.37-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05A9.3 9.3 0 0 1 12 6.92a9.3 9.3 0 0 1 2.5.35c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.06.36.32.68.94.68 1.9 0 1.37-.01 2.47-.01 2.8 0 .27.18.59.69.49A10.24 10.24 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z" />
            </svg>
            GitHub
          </button>
        </div>

        <div className="flex items-center gap-4 py-1">
          <span className="h-px flex-1 bg-black/10"></span>
          <span className="text-xs font-medium text-[#8e8b87]">
            or continue with email
          </span>
          <span className="h-px flex-1 bg-black/10"></span>
        </div>

        <label className="grid gap-2 text-sm font-semibold text-[#33312f]">
          Email address
          <input
            name="email"
            type="email"
            autoComplete="email"
            required
            className="h-12 rounded-xl border border-black/13 bg-white px-4 font-normal outline-none transition placeholder:text-[#a5a29f] focus:border-[#e67137] focus:ring-3 focus:ring-[#f6ddce]"
            placeholder="you@example.com"
          />
        </label>

        <label className="grid gap-2 text-sm font-semibold text-[#33312f]">
          <span className="flex items-center justify-between">
            Password
            <Link
              href="/forgot-password"
              className="text-xs font-semibold text-[#ce5619] hover:underline!"
            >
              Forgot password?
            </Link>
          </span>
          <span className="relative">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              className="h-12 w-full rounded-xl border border-black/13 bg-white px-4 pr-20 font-normal outline-none transition placeholder:text-[#a5a29f] focus:border-[#e67137] focus:ring-3 focus:ring-[#f6ddce]"
              placeholder="Enter your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              className="absolute inset-y-0 right-4 cursor-pointer text-xs font-semibold text-[#db5b1b]"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </span>
        </label>

        <label className="flex items-center gap-3 text-xs font-medium text-[#6c6965]">
          <input
            name="remember"
            type="checkbox"
            className="h-4 w-4 rounded border-black/20 accent-[#c35118]"
          />
          Keep me logged in
        </label>

        <button
          type="submit"
          disabled={isLoading}
          className="h-12 w-full cursor-pointer rounded-xl bg-[#272624] text-sm font-semibold text-white shadow-sm transition hover:bg-[#3e3c39] focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#d7591b]"
        >
          {isLoading ? "Logging in..." : "Log in"}
        </button>

        {status && (
          <p
            className={`rounded-xl bg-[#fbede5] px-4 py-3 text-center text-xs font-medium text-[#d0561a]
              
              ${
                isError
                  ? "bg-[#fff0ee] text-[#914d45]"
                  : "bg-[#fbede5] text-[#c25018]"
              }
              `}
            role="status"
          >
            {status}
          </p>
        )}
      </form>

      <p className="mt-7 text-center text-sm text-[#595652]">
        New to CoverPro?{" "}
        <Link
          href="/signup"
          className="font-semibold text-[#bb4e17] hover:underline!"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}
