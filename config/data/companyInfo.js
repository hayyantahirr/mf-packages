import { faqData } from "@/config/data/faqs";

/**
 * Single source of truth for static & semi-static MF Packages business knowledge.
 *
 * Used by the AI assistant's cached context (CAG) and shareable across site components
 * so updates to phone numbers, locations, delivery SLAs, MOQs, or printing methods
 * stay consistent everywhere.
 */
export const COMPANY_INFO = {
  identity: {
    name: "MF Packages",
    legalAccountName: "MF Corporation",
    tagline: "Flexible Packaging & Custom Pouches",
    foundedYear: 2018,
    teamSize: "50+ skilled professionals",
    websiteUrl: "https://mfpackages.com",
    summary:
      "Wholesale flexible packaging manufacturer and custom pouch printing supplier operating since 2018, with manufacturing in Chaozhou, China and custom printing, sales, and global distribution in Karachi, Pakistan.",
  },

  locations: {
    manufacturingFactory: {
      city: "Chaozhou",
      country: "China",
      role: "Primary flexible packaging manufacturing facility",
    },
    salesAndPrintingOffice: {
      label: "Karachi Office",
      street: "Suit #9, Rafiq Mansion, Jethamal Road",
      city: "Karachi",
      region: "Sindh",
      country: "Pakistan",
      fullAddress: "Suit #9, Rafiq Mansion, Jethamal Road, Karachi, Pakistan",
      mapsUrl: "https://www.google.com/maps/search/?api=1&query=M.F+Packages+Karachi",
      role: "Custom printing, sales, customer support, and global distribution",
    },
  },

  contact: {
    phone: "+92 332 2464729",
    whatsappNumber: "+92 332 2464729",
    whatsappUrl: "https://wa.me/923322464729",
    email: "mfpackages0@gmail.com",
    businessHours: "Available 24/7",
    salesLanguages: ["English", "Urdu"],
    social: {
      facebook: "https://www.facebook.com/MFPackages",
      instagram: "https://www.instagram.com/mfpackages/",
    },
  },

  certifications: [
    "ISO 9001 (Quality Management)",
    "ISO 14001 (Environmental Management)",
    "FDA (Food-contact safe materials)",
    "FSC (Certified sustainable Kraft paper)",
  ],

  equipment: [
    "HP Indigo 25k, 20000s, and 6900s digital presses (plateless flexible packaging, shrink labels, stickers)",
    "Heidelberg 7-color + 1 UV offset and Roland offset systems with CTP pre-press",
    "Automated post-press finishing (UV coating, lamination, box gluing, pouch forming)",
  ],

  orderingAndPricing: {
    baseCurrency: "PKR",
    supportedStorefrontCurrencies: ["PKR", "USD", "CNY", "GBP", "EUR"],
    inStockMoq: "50 PCS per size",
    inStockTierBreakpoints: [50, 100, 500, 1000],
    customPouchMoq:
      "1,000 PCS per size for custom stand-up pouches (no cylinder charges on stock sizes; lower startup quantities supported via Single Pass digital printing)",
    samplesPolicy:
      "Free in-stock samples are available if the buyer covers international express shipping. Custom printed samples usually take 5–7 days (longer for complex finishes). Request via /contact or WhatsApp.",
    checkoutPayment: {
      method: "Online Bank Transfer only",
      bankAccounts: [
        {
          bank: "Bank Alfalah",
          accountTitle: "MF Corporation",
          accountNumber: "09811007533647",
        },
        {
          bank: "Meezan Bank",
          accountTitle: "MF Corporation",
          accountNumber: "99420105704120",
        },
      ],
      confirmationInstruction:
        "After placing an order at /checkout, transfer to either bank account above and share the payment screenshot on WhatsApp (+92 332 2464729) along with your Order ID.",
      standardCheckoutShippingFeePKR: 1500,
    },
  },

  shippingAndDelivery: {
    shippedFrom: "Chaozhou, China (manufacturing) & Karachi, Pakistan (custom printing/distribution)",
    worldwideDelivery: true,
    couriers: ["DHL", "UPS", "FedEx", "Aramex", "DPEX"],
    timelines: {
      inStockDispatch: "2–3 working days after order confirmation",
      customProduction: "15–20 days for customization (10–15 days for custom paper packaging mass production; 5–7 days for custom samples)",
      expressCourierTransit: "8–10 working days",
      normalCourierTransit: "20–25 working days",
    },
    restrictions: [
      "We do NOT ship to P.O. boxes or APO/FPO addresses.",
      "Customers are responsible for any local import duties or customs taxes charged by their destination country.",
    ],
  },

  printingMethods: [
    {
      id: "single-pass",
      name: "Single Pass Digital Printing",
      path: "/printing/single-pass",
      moq: "500 PCS",
      leadTime: "5–10 business days",
      setup: "Plateless (no plate or cylinder charges)",
      bestFor: "Short runs, proofs, seasonal designs, and rapid startup launches",
    },
    {
      id: "screen",
      name: "Screen Printing",
      path: "/printing/screen",
      moq: "1,000 PCS",
      leadTime: "10–15 business days",
      setup: "Mesh screen (no cylinder charges on stock pouches)",
      bestFor: "Bold 1–3 spot color logos and opaque ink on stock pouches",
    },
    {
      id: "offset",
      name: "Offset Printing",
      path: "/printing/offset",
      moq: "1,000 PCS",
      leadTime: "15–20 business days",
      setup: "Metal plates",
      bestFor: "Pantone-matched, fine-detail multi-element artwork on paper, board, and films",
    },
    {
      id: "gravure",
      name: "Gravure Printing",
      path: "/printing/gravure",
      moq: "40,000–60,000 PCS (size-dependent)",
      leadTime: "30–45 business days",
      setup: "Engraved cylinders",
      bestFor: "High-volume mass production with up to 10-color photographic and gradient designs",
    },
  ],

  sitePages: {
    home: "/",
    shop: "/shop",
    printing: "/printing",
    blogs: "/blogs",
    about: "/about",
    contact: "/contact",
    checkout: "/checkout",
  },

  faqs: faqData,
};

/**
 * Formats COMPANY_INFO into a compact, deterministic Markdown block suitable for
 * Cache-Augmented Generation (CAG) inside the AI system prompt.
 */
export function formatCompanyInfoForPrompt() {
  const c = COMPANY_INFO;

  const bankLines = c.orderingAndPricing.checkoutPayment.bankAccounts
    .map(
      (b) =>
        `  - ${b.bank} | Account Title: ${b.accountTitle} | Account Number: ${b.accountNumber}`,
    )
    .join("\n");

  const printingLines = c.printingMethods
    .map(
      (m) =>
        `- ${m.name} (${m.path}): MOQ ${m.moq} | Lead time: ${m.leadTime} | Setup: ${m.setup} | Best for: ${m.bestFor}`,
    )
    .join("\n");

  const faqLines = c.faqs
    .map((item) => `- Q: ${item.question}\n  A: ${item.answer.replace(/\s*\n\s*/g, " ").trim()}`)
    .join("\n");

  return [
    `## Company Profile`,
    `- Name: ${c.identity.name} (founded ${c.identity.foundedYear}, ${c.identity.teamSize})`,
    `- Summary: ${c.identity.summary}`,
    `- Website: ${c.identity.websiteUrl}`,
    `- Manufacturing Factory: ${c.locations.manufacturingFactory.city}, ${c.locations.manufacturingFactory.country}`,
    `- Karachi Office: ${c.locations.salesAndPrintingOffice.fullAddress}`,
    `- Phone / WhatsApp: ${c.contact.phone} (${c.contact.whatsappUrl})`,
    `- Email: ${c.contact.email}`,
    `- Business Hours: ${c.contact.businessHours}`,
    `- Social: Facebook (${c.contact.social.facebook}), Instagram (${c.contact.social.instagram})`,
    `- Certifications: ${c.certifications.join("; ")}`,
    `- Equipment: ${c.equipment.join("; ")}`,
    ``,
    `## Ordering, Pricing & Samples`,
    `- Storefront Currencies: Base ${c.orderingAndPricing.baseCurrency}; live conversion to ${c.orderingAndPricing.supportedStorefrontCurrencies.join(", ")}`,
    `- In-Stock Plain Pouches MOQ: ${c.orderingAndPricing.inStockMoq} (tiered rates at ${c.orderingAndPricing.inStockTierBreakpoints.join(", ")} PCS)`,
    `- Custom Printed MOQ: ${c.orderingAndPricing.customPouchMoq}`,
    `- Samples: ${c.orderingAndPricing.samplesPolicy}`,
    `- Checkout Payment: ${c.orderingAndPricing.checkoutPayment.method}. ${c.orderingAndPricing.checkoutPayment.confirmationInstruction}`,
    `- Bank Accounts for Payment:\n${bankLines}`,
    `- Standard Storefront Shipping Fee: PKR ${c.orderingAndPricing.checkoutPayment.standardCheckoutShippingFeePKR} (converted at checkout)`,
    ``,
    `## Shipping & Delivery`,
    `- Couriers: ${c.shippingAndDelivery.couriers.join(", ")} (worldwide shipping)`,
    `- In-Stock Dispatch: ${c.shippingAndDelivery.timelines.inStockDispatch}`,
    `- Custom Production: ${c.shippingAndDelivery.timelines.customProduction}`,
    `- Express Transit: ${c.shippingAndDelivery.timelines.expressCourierTransit}`,
    `- Normal Transit: ${c.shippingAndDelivery.timelines.normalCourierTransit}`,
    `- Restrictions: ${c.shippingAndDelivery.restrictions.join(" ")}`,
    ``,
    `## Custom Printing Methods`,
    printingLines,
    ``,
    `## Key Website Pages`,
    `- Shop Catalog: ${c.sitePages.shop}`,
    `- Custom Printing: ${c.sitePages.printing}`,
    `- Request Quote / Samples: ${c.sitePages.contact}`,
    `- About Us: ${c.sitePages.about}`,
    `- Packaging Blog: ${c.sitePages.blogs}`,
    `- Checkout: ${c.sitePages.checkout}`,
    ``,
    `## FAQs`,
    faqLines,
  ].join("\n");
}
