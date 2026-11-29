// Dumps editable blocks (id -> inner HTML) of the Danish pages, for translation. Usage: node tools/en-dump.js <outdir> page.html...
const fs = require('fs'), path = require('path');
const { parseDocument } = require('htmlparser2');
const ROOT = path.join(__dirname, '..');
const out = process.argv[2]; fs.mkdirSync(out, { recursive: true });
for (const f of process.argv.slice(3)) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const doc = parseDocument(src, { withStartIndices: true, withEndIndices: true });
  const res = {};
  (function walk(n) {
    for (const el of n.children || []) {
      if (el.type !== 'tag') continue;
      if (el.attribs && el.attribs['data-et']) {
        const open = src.indexOf('>', el.startIndex) + 1; const close = src.lastIndexOf('</', el.endIndex);
        res[el.attribs['data-et']] = src.slice(open, close).replace(/\s+/g, ' ').trim();
      } else walk(el);
    }
  })(doc);
  fs.writeFileSync(path.join(out, f.replace('.html', '.json')), JSON.stringify(res, null, 1));
  console.log(f, Object.keys(res).length);
}
