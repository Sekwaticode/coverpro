"use client";
import { useClerk, useSession } from "@clerk/nextjs";
import { useEffect, useRef } from "react";
import { finishSignIn } from "@/lib/finish-sign-in";

const Page = () => {
  const { isLoaded, session } = useSession();
  const { buildUrlWithAuth } = useClerk();
  const hasRedirect = useRef(false);

  useEffect(() => {
    if (!isLoaded || !session || hasRedirect.current) {
      return;
    }

    hasRedirect.current = true;

    void finishSignIn({
      role: new URLSearchParams(window.location.search).get("role"),
      getToken: () => session.getToken(),
      buildUrlWithAuth,
    });
  }, [buildUrlWithAuth, isLoaded, session]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#fdfaf9] px-6">
      <div className="text-center">
        <span className="mx-auto block h-8 w-8 animate-spin rounded-full border-2 border-[#f0ddd2] border-t-[#d7591b]" />
        <h1 className="mt-5 text-xl font-semibold text-[#23211f]">
          Finishing your account
        </h1>
        <p className="mt-2 text-sm text-[#7b7773]">
          You’ll be redirected automatically.
        </p>
      </div>
    </main>
  );
};

export default Page;
