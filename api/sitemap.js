const fs = require('fs'), path = require('path');
const { readState } = require('./_blog');

// Public sitemap: GET /sitemap.xml -> static pages + published blog posts
const ORIGIN = 'https://escape-cph.dk';
const ROUTES = require('./_routes.json');
const slugOf = (f) => { const n = f.replace(/\.html$/, ''); return ROUTES[n] || n; };
const SKIP = new Set(['admin.html', 'blog-post.html', '404.html', 'tak1030.html', 'tak2057.html', 'julefrokost.html']);

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

const lastmodOf = (file) => {
  try { const m = fs.readFileSync(file, 'utf8').match(/class="last-updated">[^<]*<time datetime="(\d{4}-\d{2}-\d{2})"/); return m ? m[1] : null; } catch (e) { return null; }
};

module.exports = async function handler(req, res) {
  const urls = [];
  try {
    const root = path.join(__dirname, '..');
    const enDir = path.join(root, 'en');
    const enFiles = new Set(fs.existsSync(enDir) ? fs.readdirSync(enDir).filter((f) => f.endsWith('.html')) : []);
    const daLoc = (f) => (f === 'index.html' ? ORIGIN + '/' : ORIGIN + '/' + slugOf(f) + '/');
    const enLoc = (f) => (f === 'index.html' ? ORIGIN + '/en/' : ORIGIN + '/en/' + slugOf(f) + '/');
    for (const f of fs.readdirSync(root)) {
      if (!f.endsWith('.html') || SKIP.has(f)) continue;
      const alt = enFiles.has(f) ? { da: daLoc(f), en: enLoc(f) } : null;
      urls.push({ loc: daLoc(f), lastmod: lastmodOf(path.join(root, f)), alt });
      if (alt) urls.push({ loc: enLoc(f), lastmod: lastmodOf(path.join(enDir, f)), alt });
    }
  } catch (e) { urls.push({ loc: ORIGIN + '/' }); }
  try {
    const { state } = await readState();
    state.posts
      .filter((p) => p.status === 'published' && new Date(p.date) <= new Date())
      .forEach((p) => urls.push({ loc: ORIGIN + '/blog/' + encodeURIComponent(p.slug) + '/', lastmod: new Date(Math.max(new Date(p.date), new Date(p.updatedAt || p.date))).toISOString().slice(0, 10) }));
  } catch (e) { /* blob unavailable: static pages only */ }
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n' +
    urls.map((u) => '  <url><loc>' + esc(u.loc) + '</loc>' + (u.lastmod ? '<lastmod>' + u.lastmod + '</lastmod>' : '') +
      (u.alt ? '<xhtml:link rel="alternate" hreflang="da" href="' + esc(u.alt.da) + '"/><xhtml:link rel="alternate" hreflang="en" href="' + esc(u.alt.en) + '"/><xhtml:link rel="alternate" hreflang="x-default" href="' + esc(u.alt.da) + '"/>' : '') + '</url>').join('\n') + '\n</urlset>\n';
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(xml);
};
