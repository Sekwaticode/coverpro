import type { Metadata } from "next";
import { Bricolage_Grotesque, Manrope, Space_Mono } from "next/font/google";
import "./globals.css";
import { ClerkProvider } from "@clerk/nextjs";
import { allowIndexing, siteUrl } from "@/lib/site";

const body = Manrope({ variable: "--font-body", subsets: ["latin"] });

const display = Bricolage_Grotesque({ variable: "--font-display-face", subsets: ["latin"] });

const mono = Space_Mono({
  variable: "--font-mono-face",
  subsets: ["latin"],
  weight: ["400", "700"],
});

const title = "CoverPro | Hire trusted freelancers & service pros";
const description =
  "South Africa's escrow-backed marketplace for the gig economy: web developers, designers, content creators, photographers, event specialists, makeup and tattoo artists, trades and more.";

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title,
  description,
  robots: allowIndexing ? undefined : { index: false, follow: false },
  openGraph: {
    type: "website",
    siteName: "CoverPro",
    locale: "en_ZA",
    title,
    description,
    images: ["/coverpro-logo.png"],
  },
  twitter: { card: "summary" },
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
