// Builds the static demo into docs/ (served by GitHub Pages).
// Same front end as public/, with demo/demo-api.js answering the API calls.
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'docs');
const GENERATED = ['index.html', 'css', 'js', 'vendor'];

for (const name of GENERATED) fs.rmSync(path.join(out, name), { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'vendor'), { recursive: true });

fs.cpSync(path.join(root, 'public'), out, { recursive: true });
fs.copyFileSync(path.join(root, 'demo', 'demo-api.js'), path.join(out, 'js', 'demo-api.js'));

const vendor = {
  'chart.js': 'chart.js/dist/chart.umd.js',
  'jspdf.js': 'jspdf/dist/jspdf.umd.min.js',
  'html2canvas.js': 'html2canvas/dist/html2canvas.min.js',
};
for (const [name, rel] of Object.entries(vendor)) {
  // drop source map comments: the maps are not shipped with the demo
  const code = fs.readFileSync(path.join(root, 'node_modules', rel), 'utf8');
  fs.writeFileSync(path.join(out, 'vendor', name), code.replace(/^\/\/# sourceMappingURL=.*$/gm, ''));
}

const banner = `<div class="reminderBanner" dir="ltr">
  <span>Live demo with sample data. Nothing is sent to a server; changes last until you close this tab.</span>
</div>
`;

const indexPath = path.join(out, 'index.html');
const html = fs
  .readFileSync(indexPath, 'utf8')
  // GitHub Pages serves from /<repo>/, so absolute paths must become relative
  .replace(/(src|href)="\/(css|js|vendor)\//g, '$1="$2/')
  .replace('<header class="topbar">', `${banner}<header class="topbar">`)
  .replace('<script src="js/app.js">', '<script src="js/demo-api.js"></script>\n<script src="js/app.js">');
fs.writeFileSync(indexPath, html);

fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('Demo built in docs/');
