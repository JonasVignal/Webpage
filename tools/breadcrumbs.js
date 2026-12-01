// Builds the visible breadcrumb bar and BreadcrumbList JSON-LD for every public sub page (da + en).
// Idempotent; run after tools/en-build.js (en-build calls it automatically).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const ORIGIN = 'https://escape-cph.dk';
const SKIP = new Set(['admin.html', 'index.html', '404.html', 'tak1030.html', 'tak2057.html', 'tak1033.html', 'blog-post.html']);
const ROUTES = require('../api/_routes.json');
const L = {
  da: { home: 'Forside', aria: 'Brødkrumme', about: 'Om os', blog: 'Blog', rooms: 'Escape Rooms', vr: 'Virtual Reality' },
  en: { home: 'Home', aria: 'Breadcrumb', about: 'About us', blog: 'Blog', rooms: 'Escape Rooms', vr: 'Virtual Reality' }
};
const NAMES = { // current-page names when the page has no visible crumb text of its own
  vikings: ['Vikings', 'Vikings'], 'rogue-general': ['The Rogue General', 'The Rogue General'], 'dr-evils-plan': ['Dr. Evil’s Plan', 'Dr. Evil’s Plan'],
  'psychotic-janitor': ['The Psychotic Janitor', 'The Psychotic Janitor'], 'terrorist-cell': ['The Terrorist Cell', 'The Terrorist Cell'], hacked: ['HACKED!', 'HACKED!'],
  'stop-the-bomb': ['Stop The Bomb', 'Stop The Bomb'], faq: ['FAQ', 'FAQ'], 'om-os': ['Om os', 'About us'], herredsfogden: ['Herredsfogden', 'The Bailiff'],
  stormen: ['Stormen på København 1659', 'The Storm on Copenhagen 1659'], 'virtual-reality': ['Virtual Reality', 'Virtual Reality']
};
const ROOMS = new Set(['vikings', 'rogue-general', 'dr-evils-plan', 'psychotic-janitor', 'terrorist-cell', 'hacked']);
const txt = (h) => h.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NAV_RE = /[ \t]*<nav class="rp-crumbs"[\s\S]*?<\/nav>\n?/;
const LD_RE = /[ \t]*<script type="application\/ld\+json"[^>]*>(?:(?!<\/script>)[\s\S])*?BreadcrumbList[\s\S]*?<\/script>\n?/g;

function run(rel, lang) {
  const file = path.join(ROOT, rel); let src = fs.readFileSync(file, 'utf8');
  const base = path.basename(rel, '.html'); const t = L[lang]; const pre = lang === 'en' ? '/en' : '';
  const existing = src.match(NAV_RE);
  let cur = null;
  if (existing) { const m = existing[0].match(/aria-current="page"[^>]*>([\s\S]*?)<\/span>/) || existing[0].match(/id="crumbTitle"[^>]*>([\s\S]*?)<\//); if (m) cur = txt(m[1]); }
  if (!cur && NAMES[base]) cur = NAMES[base][lang === 'en' ? 1 : 0];
  if (!cur) cur = txt((src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || (src.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || base).replace(/\s*\|.*$/, '');
  const canon = (src.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
  if (!canon) return false;
  const trail = [{ name: t.home, href: pre + '/' }];
  const isPost = /^blog-/.test(base) && /class="blog-meta"/.test(src) && (src.match(/class="blog-meta"/g) || []).length === 1;
  if (isPost) { trail.push({ name: t.about, href: pre + '/om-os/' }, { name: t.blog, href: pre + '/blog/' }); }
  else if (/^blog(-\d+)?$/.test(base)) { trail.push({ name: t.about, href: pre + '/om-os/' }); cur = t.blog; }
  else if (ROOMS.has(base)) trail.push({ name: t.rooms, href: pre + '/escape-rooms/' });
  else if (/^vr-/.test(base) || base === 'stop-the-bomb') trail.push({ name: t.vr, href: pre + '/virtual-reality/' });
  trail.push({ name: cur, href: null });
  const nav = '  <nav class="rp-crumbs" aria-label="' + t.aria + '">\n    <div class="container">' + trail.map((x, i) => i < trail.length - 1 ? '<a href="' + x.href + '">' + esc(x.name) + '</a>' : '<span aria-current="page">' + esc(x.name) + '</span>').join('<span aria-hidden="true"> › </span>') + '</div>\n  </nav>\n';
  if (existing) src = src.replace(NAV_RE, nav);
  else { const m = src.match(/<main[^>]*>\n?/); if (!m) return false; const i = m.index + m[0].length; src = src.slice(0, i) + nav + src.slice(i); }
  const ld = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: trail.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.name, item: x.href ? ORIGIN + x.href : canon })) };
  src = src.replace(LD_RE, '').replace(/[ \t]*<script type="application\/ld\+json" id="breadcrumb-jsonld">[\s\S]*?<\/script>\n?/, '');
  src = src.replace('</head>', '  <script type="application/ld+json" id="breadcrumb-jsonld">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>\n</head>');
  fs.writeFileSync(file, src); return true;
}
let n = 0;
for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.html') && !SKIP.has(f) && run(f, 'da')) n++;
const enDir = path.join(ROOT, 'en');
if (fs.existsSync(enDir)) for (const f of fs.readdirSync(enDir)) if (f.endsWith('.html') && !SKIP.has(f) && run('en/' + f, 'en')) n++;
console.log('breadcrumbs:', n, 'pages');
