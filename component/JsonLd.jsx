import React from "react";

/**
 * Safely renders a JSON-LD <script> block on the server.
 * Escapes `<` as `\u003c` per Next.js JSON-LD security guidelines so
 * dynamic Firestore strings can never break out of the script tag.
 */
export default function JsonLd({ data, id }) {
  if (!data) return null;

  return (
    <script
      id={id}
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}
