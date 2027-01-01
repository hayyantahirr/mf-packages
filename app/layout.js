import { Geist, Geist_Mono, Inter } from "next/font/google";
import { GoogleAnalytics } from "@next/third-parties/google";
import "./globals.css";
import Navbar from "@/component/Navbar";
import Footer from "@/component/Footer";
import AIChatbot from "@/component/AIChatbot";
import ReduxProvider from "@/config/redux/ReduxProvider";
import JsonLd from "@/component/JsonLd";
import AiReferralTracker from "@/component/AiReferralTracker";
import { buildSiteGraphSchema } from "@/config/utils/schema";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata = {
  metadataBase: new URL("https://mfpackages.com"),
  title: {
    default: "MF Packages | Flexible Packaging & Custom Pouches",
    template: "%s | MF Packages",
  },
  description:
    "Wholesale flexible packaging manufacturer supplying kraft stand-up zipper pouches, flat-bottom coffee bags, retort pouches & custom logo printing from 1,000 PCS MOQ. Manufactured in Chaozhou, China and printed & distributed from Karachi, Pakistan worldwide.",
  openGraph: {
    type: "website",
    locale: "en_US",
    url: "https://mfpackages.com",
    siteName: "MF Packages",
    title: "MF Packages | Flexible Packaging & Custom Pouches",
    description:
      "Wholesale kraft paper stand-up zipper pouches, aluminum foil & coffee bags with custom Gravure and Screen printing from 1,000 PCS MOQ and no cylinder charges.",
    images: [
      {
        url: "/home_banner.webp",
        width: 1200,
        height: 630,
        alt: "MF Packages wholesale custom stand-up pouches and eco-friendly flexible packaging",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MF Packages | Flexible Packaging & Custom Pouches",
    description:
      "Wholesale kraft stand-up zipper pouches, flat-bottom coffee bags & custom logo printing from 1,000 PCS MOQ with global shipping.",
    images: ["/home_banner.webp"],
  },
};

export default function RootLayout({ children }) {
  const gaId =
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
    process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID;
  const siteGraphSchema = buildSiteGraphSchema();

  return (
    <html lang="en">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${inter.variable} antialiased bg-brand-bg text-brand-text`}
      >
        <JsonLd id="mf-site-schema" data={siteGraphSchema} />
        <AiReferralTracker />
        <ReduxProvider>
          <Navbar />
          {children}
          <Footer />
          <AIChatbot />
        </ReduxProvider>
      </body>
      {gaId && <GoogleAnalytics gaId={gaId} />}
    </html>
  );
}
