const fs = require('fs'), path = require('path');
const { readState } = require('./_blog');

// Public sitemap: GET /sitemap.xml -> static pages + published blog posts
const ORIGIN = 'https://escape-cph.dk';
const ROUTES = require('./_routes.json');
const slugOf = (f) => { const n = f.replace(/\.html$/, ''); return ROUTES[n] || n; };
const SKIP = new Set(['admin.html', 'blog-post.html', '404.html', 'tak1030.html']);

function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

module.exports = async function handler(req, res) {
  const urls = [];
  try {
    const root = path.join(__dirname, '..');
    for (const f of fs.readdirSync(root)) {
      if (!f.endsWith('.html') || SKIP.has(f)) continue;
      urls.push({ loc: f === 'index.html' ? ORIGIN + '/' : ORIGIN + '/' + slugOf(f) + '/' });
    }
    const enDir = path.join(root, 'en');
    if (fs.existsSync(enDir)) for (const f of fs.readdirSync(enDir)) if (f.endsWith('.html')) urls.push({ loc: f === 'index.html' ? ORIGIN + '/en/' : ORIGIN + '/en/' + slugOf(f) + '/' });
  } catch (e) { urls.push({ loc: ORIGIN + '/' }); }
  try {
    const { state } = await readState();
    state.posts
      .filter((p) => p.status === 'published' && new Date(p.date) <= new Date())
      .forEach((p) => urls.push({ loc: ORIGIN + '/blog/' + encodeURIComponent(p.slug) + '/', lastmod: new Date(p.date).toISOString().slice(0, 10) }));
  } catch (e) { /* blob unavailable: static pages only */ }
  const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => '  <url><loc>' + esc(u.loc) + '</loc>' + (u.lastmod ? '<lastmod>' + u.lastmod + '</lastmod>' : '') + '</url>').join('\n') + '\n</urlset>\n';
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.status(200).send(xml);
};
