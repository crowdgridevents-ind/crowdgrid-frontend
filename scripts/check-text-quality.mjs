// Runs the junk-text fixtures against the browser copy of the rules (npm run test:text).
// The same fixtures run on the server in crowdgrid-backend (npm test), and when both
// repos sit side by side this also checks that the two copies of the rules match.
import { readFileSync, existsSync } from 'node:fs';
import { textQualityError } from '../src/lib/textQuality.js';
import { textError, reasonError, nameListError } from '../src/lib/validate.js';

const here = new URL('.', import.meta.url).pathname;
const cases = JSON.parse(readFileSync(`${here}text-quality-cases.json`, 'utf8'));
let bad = 0;
for (const [p, list] of Object.entries(cases.ok)) for (const s of list) { const e = textQualityError(s, 'Field', p); if (e) { bad++; console.log(`WRONGLY REJECTED [${p}] ${s} -> ${e}`); } }
for (const [p, list] of Object.entries(cases.bad)) for (const s of list) if (!textQualityError(s, 'Field', p)) { bad++; console.log(`MISSED [${p}] ${s}`); }

const expect = (got, want, what) => { if (!(want instanceof RegExp ? want.test(got) : got === want)) { bad++; console.log(`FAIL ${what}: got "${got}"`); } };
expect(textError('   ', 'Title', 'title', { required: true }), 'Title is required', 'blank required');
expect(textError('WWWWWWWWW', 'Full name', 'personName'), /repeats "W"/, 'repeated letter');
expect(textError('सीता देवी', 'Full name', 'personName'), '', 'Marathi name');
expect(reasonError('ok'), /at least 5 characters/, 'short reason');
expect(reasonError('qwertyuiop'), /keys pressed/, 'junk reason');
expect(nameListError('Ramesh, Lata, Aai'), '', 'family names');
expect(nameListError('Ramesh, WWWWW'), /Name 2/, 'junk second name');
expect(nameListError('Ramesh, Lata, Aai', 2), /3 names for 2 people/, 'too many names');
expect(textError('Gate 2 closed.\nUse gate 4.', 'Message', 'message', { required: true }), '', 'line break in a message');
expect(textError('bad\u0007bell', 'Message', 'message'), /hidden control character/, 'control character');

const twin = `${here}../../crowdgrid-backend/utils/textQuality.js`;
if (existsSync(twin)) {
  const body = (f) => readFileSync(f, 'utf8').replace(/\/\*\*[\s\S]*?\*\/\n/, '').replace(/^(module\.exports =|export) .*$/m, '').trim();
  if (body(twin) !== body(`${here}../src/lib/textQuality.js`)) { bad++; console.log('The browser and server copies of textQuality.js differ'); }
}
const total = Object.values(cases.ok).flat().length + Object.values(cases.bad).flat().length;
console.log(bad ? `${bad} problem(s)` : `OK: ${total} fixtures and 10 field checks pass`);
process.exit(bad ? 1 : 0);
