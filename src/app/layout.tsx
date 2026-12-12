import type { Metadata, Viewport } from "next";
import { connection } from "next/server";
import { headers } from "next/headers";
import Script from "next/script";
import { Bricolage_Grotesque, Fraunces, Inter } from "next/font/google";
import { site } from "@/config/site";
import { getCanonicalUrl, localBusinessJsonLd } from "@/config/seo";
import { SiteShell } from "@/components/layout/SiteShell";
import "./globals.css";

const bricolage = Bricolage_Grotesque({
  subsets: ["latin"],
  weight: ["600"],
  variable: "--font-bricolage",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400"],
  style: ["normal", "italic"],
  variable: "--font-fraunces",
  display: "swap",
});

const siteUrl = process.env.SITE_URL?.trim();
const socialImage = getCanonicalUrl("/brand/logo.png") ?? "/brand/logo.png";

export const metadata: Metadata = {
  ...(siteUrl ? { metadataBase: new URL(siteUrl) } : {}),
  title: {
    default: `${site.name} — Event Management`,
    template: `%s | ${site.name}`,
  },
  description: `${site.name} — Premium event management for weddings, birthdays, and functions.`,
  openGraph: {
    title: site.name,
    description: `${site.name} — Premium event management for weddings, birthdays, and functions.`,
    siteName: site.name,
    locale: "en_IN",
    type: "website",
    ...(socialImage ? { images: [socialImage] } : {}),
  },
  twitter: {
    card: "summary_large_image",
    title: site.name,
    description: `${site.name} — Event planning and management.`,
    ...(socialImage ? { images: [socialImage] } : {}),
  },
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.json",
  icons: {
    icon: "/brand/favicon.png",
    shortcut: "/brand/favicon.png",
    apple: "/brand/favicon.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: site.brandColor,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection();
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  const businessJsonLd = localBusinessJsonLd();
  const currentYear = new Date().getFullYear();

  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${bricolage.variable} ${inter.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="min-h-[100dvh] flex flex-col bg-bg text-ink font-body">
        <Script
          src="https://www.googletagmanager.com/gtm.js?id=GTM-5QL7M7CK"
          strategy="afterInteractive"
          nonce={nonce}
        />
        <Script id="gtm-datalayer" strategy="afterInteractive" nonce={nonce}>
          {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());`}
        </Script>
        {businessJsonLd && (
          <script
            type="application/ld+json"
            nonce={nonce}
            dangerouslySetInnerHTML={{
              __html: JSON.stringify(businessJsonLd).replace(/</g, "\\u003c"),
            }}
          />
        )}
        <SiteShell currentYear={currentYear}>{children}</SiteShell>
      </body>
    </html>
  );
}
