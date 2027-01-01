import FAQs from "@/component/FAQs";
import Hero from "@/component/home/Hero";
import Partnership from "@/component/home/Partnership";
import Sec0 from "@/component/home/Sec0";
import Sec1 from "@/component/home/Sec1";
import Sec2 from "@/component/home/Sec2";
import Sec3 from "@/component/home/Sec3";
import Sec4 from "@/component/home/Sec4";
import Sec5 from "@/component/home/Sec5";
import JsonLd from "@/component/JsonLd";
import { faqData } from "@/config/data/faqs";
import { buildFaqSchema } from "@/config/utils/schema";
import React from "react";

export const metadata = {
  title: {
    absolute: "MF Packages | Flexible Packaging & Custom Pouches",
  },
  description:
    "Wholesale flexible packaging manufacturer with production in Chaozhou, China and printing & sales in Karachi, Pakistan. Order kraft stand-up zipper pouches, flat-bottom coffee bags & custom printed pouches from 1,000 PCS MOQ.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "https://mfpackages.com",
    title: "MF Packages | Flexible Packaging & Custom Pouches",
    description:
      "Wholesale kraft paper stand-up zipper pouches, aluminum foil, coffee & retort bags with custom Gravure and Screen printing from 1,000 PCS MOQ.",
    images: [
      {
        url: "/home_banner.webp",
        width: 1200,
        height: 630,
        alt: "MF Packages custom stand-up pouches and flexible packaging catalog",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MF Packages | Flexible Packaging & Custom Pouches",
    description:
      "Wholesale kraft stand-up zipper pouches, coffee bags & custom logo printing from 1,000 PCS MOQ.",
    images: ["/home_banner.webp"],
  },
};

const page = () => {
  const faqSchema = buildFaqSchema(faqData);
  return (
    <>
      <JsonLd id="mf-home-faq-schema" data={faqSchema} />
      <Hero />
      <Sec0 />
      {/* Our printing  */}
      <Sec5 />
      {/* Partner & Distributor */}
      <Partnership />
      {/* Our Process */}
      <Sec2 />
      {/* Our Certifications */}
      <Sec3 />
      {/* Our Top Clients */}
      <Sec1 />
      {/* Team */}
      <Sec4 />
      {/* FAQs */}
      <FAQs />
    </>
  );
};

export default page;
