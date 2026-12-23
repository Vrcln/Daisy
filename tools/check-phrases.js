// node tools/check-phrases.js [path/to/original-brief.txt]
// Verifies: exactly 143 pairs, 143 distinct languages, 143 distinct phrases,
// and (optionally) that phrases.js matches the pairs in the original brief, in order.
const fs = require('fs'), path = require('path'), vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'phrases.js'), 'utf8');
const sb = { window: {} };
vm.runInNewContext(src, sb);
const P = sb.window.PHRASES;
let ok = true;
const fail = (m) => { ok = false; console.error('FAIL:', m); };
if (P.length !== 143) fail('count is ' + P.length);
const langs = new Set(P.map(p => p[0])), texts = new Set(P.map(p => p[1]));
if (langs.size !== 143) fail('distinct languages: ' + langs.size);
if (texts.size !== 143) fail('distinct phrases: ' + texts.size);
if (P.some(p => !p[0] || !p[1])) fail('empty entry');
console.log(`pairs=${P.length} languages=${langs.size} phrases=${texts.size}`);

const brief = process.argv[2];
if (brief) {
  const t = fs.readFileSync(brief, 'utf8');
  const i = t.indexOf('[["');
  const orig = JSON.parse(t.slice(i, t.lastIndexOf(']]') + 2));
  if (orig.length !== P.length) fail(`brief has ${orig.length} pairs`);
  orig.forEach((o, k) => {
    if (!P[k] || o[0] !== P[k][0] || o[1] !== P[k][1]) fail(`mismatch at ${k}: ${JSON.stringify(o)} vs ${JSON.stringify(P[k])}`);
  });
  console.log('phrases.js matches the brief exactly, in order.');
}
const idx = (n) => P.findIndex(p => p[0] === n);
console.log('English', idx('English'), 'French', idx('French'), 'Bengali', idx('Bengali'));
process.exit(ok ? 0 : 1);
