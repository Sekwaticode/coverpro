import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, Space_Mono } from "next/font/google";
import "./globals.css";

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
    default: "Admin Dashboard | CoverPro",
    template: "%s | CoverPro Admin",
  },
  description:
    "Monitor marketplace activity, users, contracts, payments, and trust operations.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-ZA" className={`${body.variable} ${display.variable} ${mono.variable} antialiased`}>
      <body>{children}</body>
    </html>
  );
}
