// Adds a visible "Sidst opdateret" line and dateModified JSON-LD to every public page (da + en).
// Date = last git commit that really changed the page (commits touching >SITEWIDE html files are
// treated as site-wide edits such as menu/footer and skipped). Uncommitted real edits count as today.
// Idempotent. Run after tools/en-build.js (en-build calls this automatically).
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const SITEWIDE = 25;
const SKIP = new Set(['admin.html', 'blog-post.html', '404.html', 'tak1030.html', 'tak2057.html', 'tak1033.html']);
const ORIGIN = 'https://escape-cph.dk';
const DA = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december'];
const EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const sh = (c) => cp.execSync(c, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });

// ---- commit history: file -> newest "real" commit date
const log = sh('git log --name-only --format=@@%aI').split('@@').slice(1);
const real = {}, any = {}, first = {};
for (const blk of log) {
  const lines = blk.split('\n'); const date = lines[0].slice(0, 10);
  const files = lines.slice(1).filter(Boolean);
  const pages = files.filter((f) => /^(en\/)?[^/]+\.html$/.test(f) || /^i18n\/en\/.+\.txt$/.test(f)).length;
  for (const f of files) {
    if (!any[f]) any[f] = date;
    first[f] = date; // log is newest-first, so this ends as the oldest commit
    if (!real[f] && pages <= SITEWIDE) real[f] = date;
  }
}
const strip = (s) => s.replace(/[ \t]*<!--lastmod-->[\s\S]*?<!--\/lastmod-->\n?(  )?/g, '').replace(/[ \t]*<script type="application\/ld\+json" id="page-meta-jsonld">[\s\S]*?<\/script>\n?/g, '');
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
// uncommitted real edits
const dirty = new Set();
const changed = sh('git status --porcelain').split('\n').filter(Boolean).map((l) => l.slice(3).replace(/^"|"$/g, ''));
for (const f of changed) {
  if (!/\.(html|txt)$/.test(f)) continue;
  let head = ''; try { head = sh('git show HEAD:"' + f + '"'); } catch (e) { head = null; }
  const cur = fs.existsSync(path.join(ROOT, f)) ? fs.readFileSync(path.join(ROOT, f), 'utf8') : '';
  if (head === null || strip(head) !== strip(cur)) dirty.add(f);
}
const dirtyPages = [...dirty].filter((f) => /^(en\/)?[^/]+\.html$/.test(f) || /^i18n\/en\/.+\.txt$/.test(f)).length;
const dateOf = (f) => (dirty.has(f) && dirtyPages <= SITEWIDE ? today : (real[f] || first[f] || today));
const maxd = (...d) => d.filter(Boolean).sort().pop();

const fmt = (iso, en) => { const [y, m, d] = iso.split('-').map(Number); return en ? d + ' ' + EN[m - 1] + ' ' + y : d + '. ' + DA[m - 1] + ' ' + y; };
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unesc = (s) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&bull;/g, '•');
const txt = (h) => unesc(h.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

function publishedOf(daSrc) {
  const hits = daSrc.match(/class="blog-meta"[^>]*>\s*Skrevet af /g);
  if (!hits || hits.length !== 1) return null;
  const m = daSrc.match(/class="blog-meta"[^>]*>\s*Skrevet af (.+?) d\. (\d{1,2})\. (\w+) (\d{4})/);
  if (!m) return null; const mi = DA.indexOf(m[3].toLowerCase()); if (mi < 0) return null;
  return { author: txt(m[1]), date: m[4] + '-' + String(mi + 1).padStart(2, '0') + '-' + String(+m[2]).padStart(2, '0') };
}

function process_(rel, isEn) {
  const file = path.join(ROOT, rel); let src = fs.readFileSync(file, 'utf8');
  src = strip(src);
  const base = path.basename(rel);
  const daRel = base, txtRel = 'i18n/en/' + base.replace(/\.html$/, '.txt');
  const modified = isEn ? maxd(dateOf(daRel), real[txtRel] || dateOf(txtRel)) : dateOf(daRel);
  const canon = (src.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || ORIGIN + '/';
  const title = txt((src.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '');
  const h1 = txt((src.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || title);
  const daSrc = fs.readFileSync(path.join(ROOT, daRel), 'utf8');
  const pub = publishedOf(daSrc);
  const org = { '@type': 'Organization', name: 'Escape Copenhagen', url: ORIGIN + '/' };
  let ld;
  if (pub) {
    const realMod = isEn ? maxd(real[daRel], real[txtRel], (dirty.has(daRel) || dirty.has(txtRel)) && dirtyPages <= SITEWIDE ? today : null) : (dirty.has(daRel) && dirtyPages <= SITEWIDE ? today : real[daRel]);
    const dm = maxd(realMod, pub.date); // posts with no real edit since publishing show their publish date
    const img = (src.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
    ld = { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: h1, datePublished: pub.date, dateModified: dm, author: { '@type': 'Person', name: pub.author }, publisher: org, mainEntityOfPage: canon, inLanguage: isEn ? 'en' : 'da-DK' };
    if (img) ld.image = img;
    var shown = dm;
  } else {
    ld = { '@context': 'https://schema.org', '@type': 'WebPage', name: title, url: canon, dateModified: modified, inLanguage: isEn ? 'en' : 'da-DK', publisher: org };
    var shown = modified;
  }
  const label = isEn ? 'Last updated' : 'Sidst opdateret';
  const line = '<!--lastmod-->\n  <div class="container"><p class="last-updated">' + label + ': <time datetime="' + shown + '">' + fmt(shown, isEn) + '</time></p></div>\n  <!--/lastmod-->\n';
  const jsonld = '<script type="application/ld+json" id="page-meta-jsonld">' + JSON.stringify(ld).replace(/</g, '\\u003c') + '</script>\n';
  if (!/<\/head>/.test(src)) return;
  src = src.replace('</head>', '  ' + jsonld + '</head>');
  const i = src.lastIndexOf('</main>');
  if (i >= 0) src = src.slice(0, i) + line + '  ' + src.slice(i);
  else { const j = src.indexOf('<footer'); if (j < 0) return; src = src.slice(0, j) + line + '  ' + src.slice(j); }
  fs.writeFileSync(file, src);
}

let n = 0;
for (const f of fs.readdirSync(ROOT)) if (f.endsWith('.html') && !SKIP.has(f)) { process_(f, false); n++; }
const enDir = path.join(ROOT, 'en');
if (fs.existsSync(enDir)) for (const f of fs.readdirSync(enDir)) if (f.endsWith('.html') && !SKIP.has(f)) { process_('en/' + f, true); n++; }
console.log('lastmod:', n, 'pages');
