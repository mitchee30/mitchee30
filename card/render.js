// Renders the neofetch-style profile card: ASCII portrait on the left, info on
// the right, on one monospace grid (JetBrains Mono 15px, 9px columns, 28.357px rows).
//
// To change a line: edit card.json, then
//   cd card && npm install && npx playwright install chromium   (first time only)
//   npm run build
// The portrait is plain text in portrait.txt (transcribed from the original card).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const [, , specFile, out, scaleArg] = process.argv;
const spec = JSON.parse(fs.readFileSync(specFile, 'utf8'));
if (spec.portraitFile) spec.portrait = fs.readFileSync(path.resolve(path.dirname(specFile), spec.portraitFile), 'utf8').replace(/\n+$/, '').split('\n');
const C = spec.colors;

const CW = 9; // column width
const LH = 28.357; // line pitch
const X0 = 3.5; // x of column 0
const BASE1 = 83.93; // baseline of line 1
const ASC = 19.3; // baseline offset inside a 28.357px line box (JetBrains Mono 15px)
const INFO = 63; // first column of the info block
const DOTS_END = 96; // last column of the leader dots
const VALUE = 98; // value column
const RULE_END = 1164.5;

const baseline = (k) => BASE1 + (k - 1) * LH;
const x = (col) => X0 + col * CW;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const span = (col, k, text, color, weight = 400) =>
  `<div class="t" style="left:${x(col).toFixed(2)}px;top:${(baseline(k) - ASC).toFixed(3)}px;color:${color};font-weight:${weight}">${esc(text)}</div>`;
// Rules sit on whole pixels so every one renders with the same weight.
const rule = (fromCol, k) =>
  `<div class="r" style="left:${Math.round(x(fromCol))}px;width:${Math.round(RULE_END - x(fromCol))}px;top:${Math.round(baseline(k) - spec.ruleRise)}px"></div>`;

const parts = [];
spec.portrait.forEach((line, r) => parts.push(span(0, r + 1 + (spec.portraitOffset || 0), line, C.portrait)));

spec.info.forEach((item, k) => {
  if (!item || item.type === 'blank') return;
  if (item.type === 'title') {
    parts.push(span(INFO, k, item.text, C.title, 700));
    parts.push(rule(INFO + item.text.length + 1, k));
  } else if (item.type === 'header') {
    const t = `- ${item.text}`;
    parts.push(span(INFO, k, t, C.header, 700));
    parts.push(rule(INFO + t.length + 1, k));
  } else if (item.type === 'kv') {
    const key = `. ${item.key}:`;
    parts.push(span(INFO, k, key, C.key));
    parts.push(span(INFO + key.length, k, '.'.repeat(DOTS_END - (INFO + key.length) + 1), C.dots));
    parts.push(span(VALUE, k, item.value, C.value));
  } else if (item.type === 'cont') {
    parts.push(span(INFO + 2, k, '.'.repeat(DOTS_END - (INFO + 2) + 1), C.dots));
    parts.push(span(VALUE, k, item.value, C.value));
  }
});

const lines = Math.max(spec.info.length, spec.portrait.length + 1);
const height = Math.round(baseline(lines - 1) + spec.bottomPad);
const font = (w) => 'file://' + path.resolve(__dirname, `node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-${w}-normal.woff2`);
const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:JBM;src:url(${font(400)}) format('woff2');font-weight:400}
@font-face{font-family:JBM;src:url(${font(700)}) format('woff2');font-weight:700}
html,body{margin:0;background:transparent}
.card{position:relative;width:${spec.width}px;height:${height}px;background:${C.bg};border-radius:${spec.radius}px;overflow:hidden}
.t{position:absolute;font:15px/${LH}px JBM;white-space:pre;font-variant-ligatures:${spec.ligatures ? 'normal' : 'none'}}
.r{position:absolute;height:${spec.ruleThickness}px;background:${C.rule}}
</style><div class="card">${parts.join('')}</div>`;

(async () => {
  const tmp = path.resolve(out.replace(/\.png$/, '') + '.html');
  fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: spec.width, height }, deviceScaleFactor: Number(scaleArg || 1) });
  await page.goto('file://' + tmp);
  await page.evaluate(() => document.fonts.ready);
  const ok = await page.evaluate(() => document.fonts.check('15px JBM') && document.fonts.check('700 15px JBM'));
  if (!ok) throw new Error('JetBrains Mono did not load');
  await page.locator('.card').screenshot({ path: out, omitBackground: true });
  await browser.close();
  console.log(`${out}: ${spec.width}x${height} css px at ${scaleArg || 1}x`);
})();
