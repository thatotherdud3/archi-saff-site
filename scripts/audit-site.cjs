/* Static regression checks: run node scripts/audit-site.cjs. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const exists = name => fs.existsSync(path.join(root, name));
const pages = ['index.html', 'projects.html', 'project.html', 'archway-markets.html', 'inspirations.html', 'upcoming.html'];
const sandbox = { window: {} };
vm.runInNewContext(read('projects-data.js'), sandbox);
const projects = sandbox.window.ArchiSaffProjects;
assert.equal(new Set(projects.map(p => p.id)).size, projects.length, 'unique project IDs');
for (const p of projects) {
  assert.match(p.id, /^[a-z0-9-]+$/);
  const docs = [p.pdf, ...(p.journalPdfs || []).map(x => x.path), typeof p.modelPhotographyPdf === 'string' ? p.modelPhotographyPdf : p.modelPhotographyPdf?.path].filter(Boolean);
  for (const doc of docs) {
    assert.match(doc, /^assets\/pdfs\/[^?#]+\.pdf$/i);
    assert(!doc.split('/').some(part => part === '..' || part === '.'), doc);
    assert(exists(doc), 'Missing PDF: ' + doc);
  }
  if (p.pdf) assert(exists('assets/previews/' + p.id + '.jpg'), 'Missing cover: ' + p.id);
}
console.log('PASS: catalogue IDs, PDF paths and generated covers');
for (const page of pages) {
  const html = read(page);
  assert.match(html, /<meta name="description" content="[^"]+"/);
  assert.match(html, /<meta name="robots" content="(?:no)?index, follow"/);
  assert.equal([...html.matchAll(/<h1\b/g)].length, 1, page + ' H1 count');
  const ids = [...html.matchAll(/\s+id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, page + ' duplicate IDs');
  for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) assert.match(m[0], /rel="noopener noreferrer"/);
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const link = m[1];
    if (/^(?:https?:|data:|mailto:|#)/i.test(link)) continue;
    const local = decodeURIComponent(link.split(/[?#]/)[0]);
    if (local) assert(exists(local), page + ': broken path ' + local);
  }
  for (const m of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
}
console.log('PASS: six HTML pages, local links, metadata and inline JavaScript');
for (const file of ['script.js', 'projects-data.js', 'project-viewer.js']) new vm.Script(read(file));
assert.match(read('projects.html'), /href="archway-markets.html"/);
assert.match(read('archway-markets.html'), /data-project-id="archway-markets"/);
assert.match(read('project.html'), /name="robots" content="noindex, follow"/);
const viewer = read('project-viewer.js');
assert.match(viewer, /isEvalSupported: false/);
assert.match(viewer, /if \(currentRender === previousRender\)/);
assert.match(viewer, /page\.render\(\{canvasContext: context, viewport, transform\}\)/);
assert.match(viewer, /MissingPDFException/);
assert.match(read('.github/workflows/pdf-previews.yml'), /- "projects-data.js"/);
assert(!read('script.js').includes('inspData'));
console.log('PASS: JavaScript syntax, legacy project route and PDF safeguards');
