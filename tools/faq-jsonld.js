// Builds/refreshes FAQPage JSON-LD from the <details class="rp-faq-item"> blocks of a page (so markup always matches visible text).
// Usage: node tools/faq-jsonld.js page.html ...   |   require('./faq-jsonld').apply(html) -> html
const fs = require('fs'), path = require('path');
const { parseDocument } = require('htmlparser2');
const textOf = (n) => n.type === 'text' ? n.data : (n.name === 'br' ? ' ' : (n.children || []).map(textOf).join(''));
function collect(src) {
  const doc = parseDocument(src, { withStartIndices: true, withEndIndices: true });
  const qa = [];
  (function walk(n) {
    for (const el of n.children || []) {
      if (el.type !== 'tag') continue;
      if (el.name === 'details' && /\brp-faq-item\b/.test(el.attribs.class || '')) {
        const sum = (el.children || []).find((c) => c.name === 'summary');
        const body = (el.children || []).find((c) => c.name === 'div');
        if (sum && body) {
          const inner = src.slice(src.indexOf('>', body.startIndex) + 1, src.lastIndexOf('</', body.endIndex)).replace(/\s+/g, ' ').trim();
          const a = inner.replace(/<(?!\/?(a|b|strong|em|i|u|br|p|ul|ol|li)\b)[^>]*>/gi, '').replace(/\s(?!href)[a-z-]+="[^"]*"/gi, (m) => (/^\s(href)=/.test(m) ? m : ''));
          qa.push({ q: textOf(sum).replace(/\s+/g, ' ').trim(), a: a.replace(/href="(?!https?:|mailto:|tel:)([^"]*)"/g, (m, v) => 'href="https://escape-cph.dk/' + v.replace(/^\//, '') + '"') });
        }
      } else walk(el);
    }
  })(doc);
  return qa;
}
function apply(src) {
  const qa = collect(src);
  src = src.replace(/\n?[ ]*<script type="application\/ld\+json" id="faq-jsonld">[\s\S]*?<\/script>/, '');
  if (!qa.length) return src;
  const ld = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })) };
  const tag = '  <script type="application/ld+json" id="faq-jsonld">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>\n';
  return src.replace('  <link rel="shortcut icon"', tag + '  <link rel="shortcut icon"');
}
module.exports = { apply, collect };
if (require.main === module) for (const f of process.argv.slice(2)) { const p = path.resolve(f); const s = fs.readFileSync(p, 'utf8'); const o = apply(s); if (o !== s) fs.writeFileSync(p, o); console.log(f, collect(s).length, 'Q&A'); }
