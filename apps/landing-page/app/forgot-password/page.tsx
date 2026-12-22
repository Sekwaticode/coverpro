import Link from "next/link";
import { BrandMark } from "../_components/landing-page/brand-mark";
import { ForgotPasswordForm } from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <div className="relative flex min-h-svh flex-col isolate overflow-hidden bg-background font-sans">
      <div
        aria-hidden="true"
        className="dot-grid pointer-events-none absolute inset-0 -z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-32 -z-10 size-[32rem] rounded-full bg-primary/20 blur-[110px]"
      />

      <header className="relative z-10 px-5 py-7 sm:px-8 sm:py-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5"
          aria-label="CoverPro home"
        >
          <BrandMark />
          <span className="font-display text-[22px] font-bold tracking-[-0.03em]">
              Cover<span className="text-[#e8552a]">Pro</span>
            </span>
        </Link>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
        <ForgotPasswordForm />
      </main>
    </div>
  );
}
