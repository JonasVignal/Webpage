// Genererer FAQPage JSON-LD direkte fra den synlige FAQ i dine HTML-filer,
// så markup altid matcher teksten på siden 1:1.
//
// Brug:   npm install cheerio
//         node generate-faq-schema.mjs faq/index.html index.html
//
// Antagelse: hvert spørgsmål er en <h3>, og svaret er elementerne efter den
// frem til næste <h3> eller <h2>. Scriptet indsætter/erstatter
// <script type="application/ld+json" id="faq-schema"> i <head>.
// Kør det igen, hver gang du retter i FAQ'en.

import { readFileSync, writeFileSync } from "node:fs";
import * as cheerio from "cheerio";

// Snævr evt. ind til din FAQ-container, fx "#faq" eller "main .faq".
const FAQ_SCOPE = process.env.FAQ_SCOPE || "main";

const clean = (s) => s.replace(/\s+/g, " ").trim();

function buildFaq($) {
  const scope = $(FAQ_SCOPE).length ? $(FAQ_SCOPE) : $("body");
  const items = [];

  scope.find("h3").each((_, h) => {
    const q = clean($(h).text());
    if (!q.endsWith("?")) return; // spring over rumnavne, adresser o.l.

    const parts = [];
    let el = $(h).next();
    while (el.length && !el.is("h2, h3")) {
      const t = clean(el.text());
      if (t) parts.push(t);
      el = el.next();
    }
    // Svar ligger måske i en wrapper (accordion) i stedet for som søskende
    if (!parts.length) {
      const wrap = $(h).closest("details, .faq-item, .accordion-item");
      if (wrap.length) {
        const t = clean(wrap.text().replace($(h).text(), ""));
        if (t) parts.push(t);
      }
    }
    const a = parts.join(" ");
    if (a) items.push({ q, a });
  });

  return items;
}

for (const file of process.argv.slice(2)) {
  const html = readFileSync(file, "utf8");
  const $ = cheerio.load(html, { decodeEntities: false });
  const items = buildFaq($);

  if (!items.length) {
    console.warn(`⚠ ${file}: fandt ingen spørgsmål (h3 der slutter med "?")`);
    continue;
  }

  const schema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "da-DK",
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };

  $("#faq-schema").remove();
  $("head").append(
    `\n<script type="application/ld+json" id="faq-schema">\n${JSON.stringify(schema, null, 2)}\n</script>\n`
  );
  writeFileSync(file, $.html());
  console.log(`✓ ${file}: ${items.length} spørgsmål`);
  items.forEach(({ q }) => console.log(`   - ${q}`));
}
