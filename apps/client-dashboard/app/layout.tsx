import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, Space_Mono } from "next/font/google";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { Provider } from "./provider";
import { Toaster } from "sonner";

const body = Manrope({ variable: "--font-body", subsets: ["latin"] });

const display = Bricolage_Grotesque({ variable: "--font-display-face", subsets: ["latin"] });

const mono = Space_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: {
    default: "Client Dashboard | CoverPro",
    template: "%s | CoverPro",
  },
  description:
    "Book verified pros at fixed prices and pay safely through escrow.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-ZA" className={`${body.variable} ${display.variable} ${mono.variable} antialiased`}>
      <body>
        <ClerkProvider>
          <Provider>{children}</Provider>
          <Toaster />
        </ClerkProvider>
      </body>
    </html>
  );
}
