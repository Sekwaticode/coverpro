import Link from "next/link";
import { BrandMark } from "../_components/landing-page/brand-mark";
import { SignupForm } from "./signup-form";
import styles from "./signup.module.css";

function ClientIllustration() {
  return (
    <svg
      viewBox="0 0 96 96"
      className="h-24 w-24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="38" cy="30" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        d="M20 67V56c0-11 8-19 19-19 4 0 8 1 11 3"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect
        x="42"
        y="52"
        width="34"
        height="25"
        rx="5"
        stroke="currentColor"
        strokeWidth="4"
      />
      <path
        d="M53 52v-4c0-3 2-5 5-5h3c3 0 5 2 5 5v4M43 63h32"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function FreelancerIllustration() {
  return (
    <svg
      viewBox="0 0 96 96"
      className="h-24 w-24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="38" cy="30" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        d="M20 67V56c0-11 8-19 19-19 5 0 9 1 13 4"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path
        d="M48 75h34M56 51h28l-6 24H50l6-24Z"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      <circle cx="70" cy="63" r="3" fill="currentColor" />
    </svg>
  );
}

const roles = [
  {
    title: "Client",
    description: "Book a pro at a fixed price",
    href: "/signup?role=client",
    illustration: <ClientIllustration />,
  },
  {
    title: "Service provider",
    description: "Offer your services and get paid",
    href: "/signup?role=freelancer",
    illustration: <FreelancerIllustration />,
  },
];

interface SignUpPageProps {
  searchParams: Promise<{
    role?: string | string[];
  }>;
}

export default async function SignUpPage({ searchParams }: SignUpPageProps) {
  const roleParam = (await searchParams).role;
  const role =
    roleParam === "client" || roleParam === "freelancer"
      ? roleParam
      : undefined;

  if (role) {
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
          <SignupForm role={role} />
        </main>
      </div>
    );
  }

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
        <div className="w-full max-w-5xl text-center">
          <h1 className={`${styles.title} text-[#1b1522]`}>
            Welcome to CoverPro
          </h1>
          <p className="mt-7 text-base font-semibold text-[#696663] sm:text-lg">
            Which describes you best?
          </p>

          <div className="mx-auto mt-12 grid max-w-132 gap-5 sm:grid-cols-2">
            {roles.map((role) => (
              <Link
                key={role.title}
                href={role.href}
                className="group rounded-3xl border border-border bg-card p-5 text-left transition duration-200 hover:-translate-y-1 hover:border-black/20 hover:shadow-xl hover:shadow-black/6 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#d2571a]"
              >
                <div
                  className="flex aspect-square items-center justify-center rounded-2xl bg-background text-foreground"
                >
                  {role.illustration}
                </div>
                <div className="px-3 pb-1 pt-6 text-center">
                  <h2
                    className={`${styles.roleTitle} flex items-center justify-center gap-2 text-xl whitespace-nowrap text-foreground`}
                  >
                    {role.title}
                    <span
                      className="transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    >
                      →
                    </span>
                  </h2>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {role.description}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-5 py-8 text-center text-sm font-medium text-[#1b1522] sm:text-base">
        Already have an account?{" "}
        <Link
          href="/login"
          className="font-semibold text-[#ba4d17] hover:underline! underline-offset-2"
        >
          Log in
        </Link>
      </footer>
    </div>
  );
}
