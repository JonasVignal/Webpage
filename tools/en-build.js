// Builds en/*.html from the Danish pages + i18n/en/<page>.txt (lines 'id | English inner HTML', plus _title, _desc) + i18n/chrome.json.
// Usage: node tools/en-build.js
const fs = require('fs'), path = require('path');
const { parseDocument } = require('htmlparser2');
const faqLd = require('./faq-jsonld');
const ROOT = path.join(__dirname, '..');
const TR = path.join(ROOT, 'i18n', 'en');
const chrome = JSON.parse(fs.readFileSync(path.join(ROOT, 'i18n', 'chrome.json'), 'utf8'));
const ORIGIN = 'https://escape-cph.dk';
const ROUTES = JSON.parse(fs.readFileSync(path.join(ROOT, 'api', '_routes.json'), 'utf8'));
const BYPATH = Object.fromEntries(Object.entries(ROUTES).map(([k, v]) => [v, k]));
const routeOf = (name) => ROUTES[name] || name;
const pages = fs.readdirSync(TR).filter((f) => f.endsWith('.txt')).map((f) => f.replace('.txt', '.html'));
const have = new Set(pages);
const common = {};
try { fs.readFileSync(path.join(ROOT, 'i18n', 'common.txt'), 'utf8').split('\n').forEach((l) => { const i = l.indexOf(' || '); if (i > 0) common[l.slice(0, i).trim()] = l.slice(i + 4).trim(); }); } catch (e) {}
const attrs = {};
try { fs.readFileSync(path.join(ROOT, 'i18n', 'attrs.txt'), 'utf8').split('\n').forEach((l) => { const i = l.indexOf(' || '); if (i > 0) attrs[l.slice(0, i).trim()] = l.slice(i + 4).trim(); }); } catch (e) {}
const MONTHS = { januar: 'January', februar: 'February', marts: 'March', april: 'April', maj: 'May', juni: 'June', juli: 'July', august: 'August', september: 'September', oktober: 'October', november: 'November', december: 'December' };
function metaLine(d) { const m = d.match(/^Skrevet af (.+?) d\. (\d+)\. (\p{L}+) (\d{4})$/u); return m && MONTHS[m[3]] ? 'Written by ' + m[1] + ' on ' + m[2] + ' ' + MONTHS[m[3]] + ' ' + m[4] : undefined; }
function parseTx(file) { const o = {}; try { fs.readFileSync(file, 'utf8').split('\n').forEach((l) => { const m = l.match(/^(_?[a-z]\w*)\s*\|\s?(.*)$/); if (m) o[m[1]] = m[2].trim(); }); } catch (e) {} return o; }
const plain = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&#8211;/g, '–').replace(/&#8217;/g, '’').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
function firstBody(tr) { for (const k of Object.keys(tr).filter((x) => /^t\d+$/.test(x)).sort((a, b) => a.slice(1) - b.slice(1))) { if (k === 't1' || k === 't2') continue; const t = plain(tr[k]); if (t.length >= 60) return t; } return ''; }
function cut(t, n) { if (t.length <= n) return t.replace(/\s+$/, ''); const c = t.slice(0, n); return c.slice(0, c.lastIndexOf(' ')).replace(/[,;:.\s]+$/, '') + '…'; }
const postCache = {};
function postTr(file) { return postCache[file] || (postCache[file] = parseTx(path.join(TR, file.replace('.html', '.txt')))); }
const raw = {};
try { fs.readFileSync(path.join(ROOT, 'i18n', 'raw.txt'), 'utf8').split('\n').forEach((l) => { const i = l.indexOf(' || '); if (i > 0) raw[l.slice(0, i).normalize('NFC').replace(/\s+/g, ' ').trim()] = l.slice(i + 4).trim(); }); } catch (e) {}
const norm = (x) => x.replace(/\s+/g, ' ').trim();
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
fs.mkdirSync(path.join(ROOT, 'en'), { recursive: true });
let missingTotal = 0;
for (const f of pages) {
  const tr = {};
  fs.readFileSync(path.join(TR, f.replace('.html', '.txt')), 'utf8').split('\n').forEach((l) => { const m = l.match(/^(_?[a-z]\w*)\s*\|\s?(.*)$/); if (m) tr[m[1]] = m[2].trim(); });
  let src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const dkH1 = (src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1];
  // 1) editable blocks
  const doc = parseDocument(src, { withStartIndices: true, withEndIndices: true });
  const edits = []; let lastCard = null;
  (function walk(n) {
    for (const el of n.children || []) {
      if (el.type !== 'tag') continue;
      const id = el.attribs && el.attribs['data-et'];
      if (id) {
        const open = src.indexOf('>', el.startIndex) + 1, close = src.lastIndexOf('</', el.endIndex);
        const dk = norm(src.slice(open, close));
        let t = tr[id] !== undefined ? tr[id] : (common[dk] !== undefined ? common[dk] : metaLine(plain(dk)));
        if (t === undefined && /^blog(-\d)?\.html$/.test(f)) { // blog listing cards derived from the translated posts
          const a0 = dk.match(/^<a href="\/(blog-[^"\/]+)\/">/), a = a0 && [a0[0], a0[1] + '.html', a0[1]];
          if (a && postTr(a[1]).t1) t = '<a href="/' + a[2] + '/">' + postTr(a[1]).t1 + '</a>';
          else if (/^[^<]/.test(dk) && lastCard && postTr(lastCard).t1) { t = cut(firstBody(postTr(lastCard)), 215); lastCard = null; }
          if (a) lastCard = a[1];
        }
        if (t !== undefined) edits.push([open, close, t]); else { missingTotal++; if (process.env.SHOW) console.log('MISSING', f, id, norm(src.slice(open, close)).slice(0, 70)); }
      } else walk(el);
    }
  })(doc);
  (function walkText(n, inEt) { // bare text nodes (not inside an editable block)
    for (const c of n.children || []) {
      if (c.type === 'text') { if (inEt) continue; const t = c.data.normalize('NFC').replace(/\s+/g, ' ').trim(); if (raw[t] !== undefined) { const m = src.slice(c.startIndex, c.endIndex + 1).match(/^(\s*)[\s\S]*?(\s*)$/); edits.push([c.startIndex, c.endIndex + 1, m[1] + raw[t] + m[2]]); } }
      else if (c.type === 'tag') walkText(c, inEt || (c.attribs && 'data-et' in c.attribs));
    }
  })(doc, false);
  edits.sort((a, b) => b[0] - a[0]).forEach(([s, e, t]) => { src = src.slice(0, s) + t + src.slice(e); });
  // 2) shared chrome (exact text nodes)
  for (const [da, en] of Object.entries(chrome)) {
    const re = new RegExp('>(\\s*)' + da.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s*)<', 'g');
    src = src.replace(re, (m, a, b) => '>' + a + en + b + '<');
  }
  // 2b) text directly before an inline <span> (e.g. FAQ topic chips with counters)
  src = src.replace(/(class="faq-chip"[^>]*>)([^<]+)(<span>)/g, (m, a, t, c) => a + (chrome[t.trim()] || t) + c);
  // 2d) breadcrumb + image alts that repeat the Danish post title
  if (/^blog-/.test(f) && tr.t1) {
    const h1 = dkH1;
    const enTitle = plain(tr.t1);
    src = src.replace(/(<span aria-current="page">)[^<]*(<\/span>)/, '$1' + enTitle + '$2');
    if (h1) { const dk0 = plain(h1); src = src.replace(/\balt="([^"]*)"/g, (m, a) => (a.replace(/&amp;/g, '&').replace(/&#x27;/g, "'") === dk0 ? 'alt="' + enTitle.replace(/"/g, '&quot;') + '"' : m)); }
    if (h1) { const dk = plain(h1); src = src.replace(/\balt="([^"]*?) – ([^"]*)"/g, (m, a, b) => (b.replace(/&amp;/g, '&') === dk ? 'alt="' + a + ' – ' + enTitle.replace(/"/g, '&quot;') + '"' : m)); }
  }
  // 2c) previous/next post links: titles come from the translated posts
  src = src.replace(/(<a class="(?:prev|next)" href="\/(blog-[^"\/]+)\/"><span>[^<]*<\/span><strong>)([^<]*)(<\/strong>)/g, (m, a, h, t, z) => (postTr(h + '.html').t1 ? a + postTr(h + '.html').t1 + z : m));
  // 3) head
  let title = tr._title, desc = tr._desc;
  if (!title && tr.t1 && /^blog-/.test(f)) title = plain(tr.t1) + ' | Blog | Escape CPH';
  if (!desc && /^blog-/.test(f)) desc = cut(firstBody(tr), 155);
  src = src.replace('<html lang="da-DK">', '<html lang="en">');
  if (title) src = src.replace(/<title>.*?<\/title>/s, '<title>' + esc(title) + '</title>').replace(/(og:title" content=")[^"]*"/, '$1' + esc(title) + '"').replace(/(twitter:title" content=")[^"]*"/, '$1' + esc(title) + '"');
  if (desc) src = src.replace(/(<meta name="description" content=")[^"]*"/, '$1' + esc(desc) + '"').replace(/(og:description" content=")[^"]*"/, '$1' + esc(desc) + '"');
  const slug = routeOf(f.replace(/\.html$/, ''));
  const daUrl = f === 'index.html' ? ORIGIN + '/' : ORIGIN + '/' + slug + '/';
  const enUrl = f === 'index.html' ? ORIGIN + '/en/' : ORIGIN + '/en/' + slug + '/';
  src = src.replace(/\n?[ ]*<link rel="alternate" hreflang="[^"]*" href="[^"]*">/g, '');
  src = src.replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + enUrl + '">\n  <link rel="alternate" hreflang="da" href="' + daUrl + '">\n  <link rel="alternate" hreflang="en" href="' + enUrl + '">\n  <link rel="alternate" hreflang="x-default" href="' + daUrl + '">')
    .replace(/(og:url" content=")[^"]*"/, '$1' + enUrl + '"').replace('og:locale" content="da_DK"', 'og:locale" content="en_GB"');
  // 4) language switch
  src = src.replace(/<button class="lang-btn active" title="Dansk">/, '<button class="lang-btn" title="Dansk" onclick="location.href=\'/' + (f === 'index.html' ? '' : slug + '/') + '\'">')
    .replace(/<button class="lang-btn" title="English" onclick="toggleLanguageAlert\(\)">/, '<button class="lang-btn active" title="English">');
  src = src.replace(/\b(alt|title|aria-label|placeholder|data-alt)="([^"]*)"/g, (m, a, v) => {
    const k = v.replace(/&#x27;/g, "'");
    if (attrs[k] !== undefined) return a + '="' + attrs[k].replace(/"/g, '&quot;') + '"';
    if (/^Se billede: /.test(v)) { const r = v.slice(12).replace(/&#x27;/g, "'"); return a + '="View image: ' + (attrs[r] !== undefined ? attrs[r] : r) + '"'; }
    return m;
  });
  // 5) links & assets
  src = src.replace(/\b(href|src|data-full|poster|data-src)="([^"]*)"/g, (m, attr, v) => {
    if (attr === 'href') { const r = v.match(/^\/(escape-rooms\/[\w-]+)\/(#.*)?$/); if (r && BYPATH[r[1]] && have.has(BYPATH[r[1]] + '.html')) return attr + '="/en/' + r[1] + '/' + (r[2] || '') + '"'; }
    if (attr === 'href' && v === '/teambuilding-for-virksomheder/teambuilding-hos-jer/' && !have.has('teambuilding-hos-jer.html')) return attr + '="/en/#erhverv"';
    if (attr === 'href' && v === '/institutioner-og-skoler/' && !have.has('institutioner-og-skoler.html')) return attr + '="/en/#erhverv"';
    if (attr === 'href' && v === '/virtual-reality/stop-the-bomb/' && !have.has('stop-the-bomb.html')) return attr + '="/en/#room-stopbomb"';
    if (attr === 'href' && v === '/familieaktiviteter-i-koebenhavn/' && !have.has('familieaktiviteter-i-koebenhavn.html')) return attr + '="/en/#aktiviteter"';
    if (attr === 'href' && v === '/polterabend-i-koebenhavn/' && !have.has('polterabend-i-koebenhavn.html')) return attr + '="/en/#aktiviteter"';
    if (attr === 'href' && v === '/julefrokost/' && !have.has('julefrokost.html')) return attr + '="/en/#erhverv"';
    if (attr === 'href' && v === '/teambuilding-i-koebenhavn/' && !have.has('teambuilding-i-koebenhavn.html')) return attr + '="/en/#teambuilding"';
    if (attr === 'href') { const c = v.match(/^\/([\w-]*)\/?(#.*)?$/); if (c) { const n = c[1] === '' ? 'index' : c[1]; if (have.has(n + '.html')) return attr + '="/en/' + (n === 'index' ? '' : n + '/') + (c[2] || '') + '"'; } }
    if (!v || /^(https?:|\/\/|#|mailto:|tel:|javascript:|data:|\/)/.test(v)) return m;
    const [p, h] = v.split('#');
    if (/\.html$/.test(p)) {
      const n = p.replace(/\.html$/, '');
      if (attr === 'href' && have.has(p)) return attr + '="/en/' + (n === 'index' ? '' : n + '/') + (h ? '#' + h : '') + '"';
      return attr + '="/' + (n === 'index' ? '' : n + '/') + (h ? '#' + h : '') + '"';
    }
    return attr + '="/' + v + '"';
  });
  src = src.replace(/url\((['"]?)(?!https?:|\/|data:|#)([^)'"]+)\1\)/g, (m, q, v) => 'url(' + q + '/' + v + q + ')');
  src = src.replace(/\bsrcset="([^"]*)"/g, (m, v) => 'srcset="' + v.replace(/(^|,\s*)(?!https?:|\/)([^\s,]+)/g, '$1/$2') + '"');
  src = faqLd.apply(src);
  fs.writeFileSync(path.join(ROOT, 'en', f), src);
}
console.log('built', pages.length, 'pages; untranslated blocks:', missingTotal);
require('./breadcrumbs.js');
require('./lastmod.js');
