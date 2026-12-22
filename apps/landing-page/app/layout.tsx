import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, Space_Mono } from "next/font/google";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";

const body = Manrope({ variable: "--font-body", subsets: ["latin"] });

const display = Bricolage_Grotesque({ variable: "--font-display-face", subsets: ["latin"] });

const mono = Space_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "CoverPro | Hire trusted freelancers & service pros",
  description:
    "South Africa's escrow-backed marketplace for the gig economy: web developers, designers, content creators, photographers, event specialists, makeup and tattoo artists, trades and more.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en-ZA"
      className={`${body.variable} ${display.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ClerkProvider>{children}</ClerkProvider>
      </body>
    </html>
  );
}
