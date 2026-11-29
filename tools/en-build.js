// Builds en/*.html from the Danish pages + i18n/en/<page>.txt (lines 'id | English inner HTML', plus _title, _desc) + i18n/chrome.json.
// Usage: node tools/en-build.js
const fs = require('fs'), path = require('path');
const { parseDocument } = require('htmlparser2');
const ROOT = path.join(__dirname, '..');
const TR = path.join(ROOT, 'i18n', 'en');
const chrome = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n', 'chrome.json'), 'utf8'));
const ORIGIN = 'https://escape-cph.dk';
const pages = fs.readdirSync(TR).filter((f) => f.endsWith('.txt')).map((f) => f.replace('.txt', '.html'));
const have = new Set(pages);
const common = {};
try { fs.readFileSync(path.join(ROOT, 'i18n', 'common.txt'), 'utf8').split('\n').forEach((l) => { const i = l.indexOf(' || '); if (i > 0) common[l.slice(0, i).trim()] = l.slice(i + 4).trim(); }); } catch (e) {}
const attrs = {};
try { fs.readFileSync(path.join(ROOT, 'i18n', 'attrs.txt'), 'utf8').split('\n').forEach((l) => { const i = l.indexOf(' || '); if (i > 0) attrs[l.slice(0, i).trim()] = l.slice(i + 4).trim(); }); } catch (e) {}
const norm = (x) => x.replace(/\s+/g, ' ').trim();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
fs.mkdirSync(path.join(ROOT, 'en'), { recursive: true });
let missingTotal = 0;
for (const f of pages) {
  const tr = {};
  fs.readFileSync(path.join(TR, f.replace('.html', '.txt')), 'utf8').split('\n').forEach((l) => { const m = l.match(/^(_?[a-z]\w*)\s*\|\s?(.*)$/); if (m) tr[m[1]] = m[2].trim(); });
  let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  // 1) editable blocks
  const doc = parseDocument(src, { withStartIndices: true, withEndIndices: true });
  const edits = [];
  (function walk(n) {
    for (const el of n.children || []) {
      if (el.type !== 'tag') continue;
      const id = el.attribs && el.attribs['data-et'];
      if (id) {
        const open = src.indexOf('>', el.startIndex) + 1, close = src.lastIndexOf('</', el.endIndex);
        const t = tr[id] !== undefined ? tr[id] : common[norm(src.slice(open, close))];
        if (t !== undefined) edits.push([open, close, t]); else { missingTotal++; if (process.env.SHOW) console.log('MISSING', f, id, norm(src.slice(open, close)).slice(0, 70)); }
      } else walk(el);
    }
  })(doc);
  edits.sort((a, b) => b[0] - a[0]).forEach(([s, e, t]) => { src = src.slice(0, s) + t + src.slice(e); });
  // 2) shared chrome (exact text nodes)
  for (const [da, en] of Object.entries(chrome)) {
    const re = new RegExp('>(\\s*)' + da.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s*)<', 'g');
    src = src.replace(re, (m, a, b) => '>' + a + en + b + '<');
  }
  // 2b) text directly before an inline <span> (e.g. FAQ topic chips with counters)
  src = src.replace(/(class="faq-chip"[^>]*>)([^<]+)(<span>)/g, (m, a, t, c) => a + (chrome[t.trim()] || t) + c);
  // 3) head
  const title = tr._title, desc = tr._desc;
  src = src.replace('<html lang="da-DK">', '<html lang="en">');
  if (title) src = src.replace(/<title>.*?<\/title>/s, '<title>' + esc(title) + '</title>').replace(/(og:title" content=")[^"]*"/, '$1' + esc(title) + '"').replace(/(twitter:title" content=")[^"]*"/, '$1' + esc(title) + '"');
  if (desc) src = src.replace(/(<meta name="description" content=")[^"]*"/, '$1' + esc(desc) + '"').replace(/(og:description" content=")[^"]*"/, '$1' + esc(desc) + '"');
  const daUrl = f === 'index.html' ? ORIGIN + '/' : ORIGIN + '/' + f;
  const enUrl = f === 'index.html' ? ORIGIN + '/en/' : ORIGIN + '/en/' + f;
  src = src.replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + enUrl + '">\n  <link rel="alternate" hreflang="da" href="' + daUrl + '">\n  <link rel="alternate" hreflang="en" href="' + enUrl + '">\n  <link rel="alternate" hreflang="x-default" href="' + daUrl + '">')
    .replace(/(og:url" content=")[^"]*"/, '$1' + enUrl + '"').replace('og:locale" content="da_DK"', 'og:locale" content="en_GB"');
  // 4) language switch
  src = src.replace(/<button class="lang-btn active" title="Dansk">/, '<button class="lang-btn" title="Dansk" onclick="location.href=\'/' + (f === 'index.html' ? '' : f) + '\'">')
    .replace(/<button class="lang-btn" title="English" onclick="toggleLanguageAlert\(\)">/, '<button class="lang-btn active" title="English">');
  src = src.replace(/\b(alt|title|aria-label|placeholder|data-alt)="([^"]*)"/g, (m, a, v) => {
    const k = v.replace(/&#x27;/g, "'");
    if (attrs[k] !== undefined) return a + '="' + attrs[k].replace(/"/g, '&quot;') + '"';
    if (/^Se billede: /.test(v)) { const r = v.slice(12).replace(/&#x27;/g, "'"); return a + '="View image: ' + (attrs[r] !== undefined ? attrs[r] : r) + '"'; }
    return m;
  });
  // 5) links & assets
  src = src.replace(/\b(href|src|data-full|poster|data-src)="([^"]*)"/g, (m, attr, v) => {
    if (!v || /^(https?:|\/\/|#|mailto:|tel:|javascript:|data:|\/)/.test(v)) return m;
    const [p, h] = v.split('#');
    if (/\.html$/.test(p)) {
      if (attr === 'href' && have.has(p)) return attr + '="/en/' + (p === 'index.html' ? '' : p) + (h ? '#' + h : '') + '"';
      return attr + '="/' + (p === 'index.html' ? '' : p) + (h ? '#' + h : '') + '"';
    }
    return attr + '="/' + v + '"';
  });
  src = src.replace(/url\((['"]?)(?!https?:|\/|data:|#)([^)'"]+)\1\)/g, (m, q, v) => 'url(' + q + '/' + v + q + ')');
  src = src.replace(/\bsrcset="([^"]*)"/g, (m, v) => 'srcset="' + v.replace(/(^|,\s*)(?!https?:|\/)([^\s,]+)/g, '$1/$2') + '"');
  fs.writeFileSync(path.join(ROOT, 'en', f), src);
}
console.log('built', pages.length, 'pages; untranslated blocks:', missingTotal);
