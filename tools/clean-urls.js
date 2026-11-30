// One-off migration to clean URLs (cleanUrls + trailingSlash): internal page links x.html -> /x/, relative assets -> root-absolute,
// canonical/hreflang/og:url -> clean. Safe to re-run. Usage: node tools/clean-urls.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const pages = new Set(fs.readdirSync(ROOT).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)));
const clean = (name) => (name === 'index' ? '/' : '/' + name + '/');
const ORIGIN = 'https://escape-cph.dk';
let changed = 0;
for (const f of fs.readdirSync(ROOT).filter((x) => x.endsWith('.html'))) {
  let s = fs.readFileSync(path.join(ROOT, f), 'utf8'); const o = s;
  s = s.replace(/\b(href|src|data-full|poster|data-src)="([^"]*)"/g, (m, attr, v) => {
    if (!v || /^(https?:|\/\/|#|mailto:|tel:|javascript:|data:|\/)/.test(v)) {
      const a = v.match(new RegExp('^' + ORIGIN.replace(/[.]/g, '\\.') + '/([\\w-]+)\\.html(#.*)?$'));
      if (a && pages.has(a[1]) && a[1] !== 'admin') return attr + '="' + clean(a[1]) + (a[2] || '') + '"'; // content links to the (old) absolute address
      return m;
    }
    const [p, h] = [v.split('#')[0], v.includes('#') ? '#' + v.split('#').slice(1).join('#') : ''];
    const mm = p.match(/^([\w-]+)\.html$/);
    if (mm && pages.has(mm[1]) && attr === 'href') return attr + '="' + clean(mm[1]) + h + '"';
    return attr + '="/' + v + '"';
  });
  s = s.replace(/url\((['"]?)(?!https?:|\/|data:|#)([^)'"]+)\1\)/g, (m, q, v) => 'url(' + q + '/' + v + q + ')');
  s = s.replace(/\b(canonical" href|hreflang="[a-z-]+" href|og:url" content)="(https:\/\/escape-cph\.dk)\/([\w-]+)\.html"/g, (m, a, b, n) => a + '="' + b + clean(n) + '"');
  s = s.replace(/<meta property="og:url" content="https:\/\/escape-cph\.dk\/([\w-]+)\.html"/g, (m, n) => '<meta property="og:url" content="' + ORIGIN + clean(n) + '"');
  s = s.replace(/"item":"https:\/\/escape-cph\.dk\/([\w-]+)\.html"/g, (m, n) => '"item":"' + ORIGIN + clean(n) + '"');
  s = s.replace(/location\.href='\/en\/([\w-]+)\.html'/g, (m, n) => "location.href='/en" + clean(n) + "'");
  // <link> tags (canonical / hreflang) must stay absolute
  s = s.replace(/<link rel="(canonical|alternate)"([^>]*?)href="([^"]*)"/g, (m, rel, mid, v) => {
    let u = v;
    const e = u.match(/^(?:https:\/\/escape-cph\.dk)?\/en\/([\w-]+)\.html$/); if (e) u = '/en' + clean(e[1]);
    const d = u.match(/^(?:https:\/\/escape-cph\.dk)?\/([\w-]+)\.html$/); if (d && pages.has(d[1])) u = clean(d[1]);
    if (u.startsWith('/')) u = ORIGIN + u;
    return '<link rel="' + rel + '"' + mid + 'href="' + u + '"';
  });
  if (s !== o) { fs.writeFileSync(path.join(ROOT, f), s); changed++; }
}
console.log('rewrote', changed, 'pages');
