// Input rules shared by every form.
// Keep in sync with crowdgrid-backend/utils/validate.js (the server checks the same rules).
import { phoneError } from './phone';
import { textQualityError } from './textQuality';

export { textQualityError };

/** Allowed characters per kind of field, and how to strip anything else while typing. */
export const KINDS = {
  name: { re: /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u, strip: /[^\p{L}\p{M} .'-]/gu, hint: "letters, spaces and . ' - only" },
  place: { re: /^[\p{L}\p{M}\d][\p{L}\p{M}\d .,'&()/#:-]*$/u, strip: /[^\p{L}\p{M}\d .,'&()/#:-]/gu, hint: 'letters, numbers, spaces and , . - / # & ( ) only' },
  code: { re: /^[A-Za-z0-9][A-Za-z0-9 ./-]*$/, strip: /[^A-Za-z0-9 ./-]/g, hint: 'letters, numbers and / . - only' },
  // free text keeps line breaks and tabs (multi-line boxes); other control characters are refused
  text: { re: /^(?:[^\p{Cc}]|[\t\n\r])*$/su, strip: null, hint: 'no control characters' },
};

export const LIMITS = {
  personName: { min: 2, max: 80, kind: 'name', quality: 'name' },
  city: { min: 2, max: 60, kind: 'name', quality: 'name' },
  title: { min: 3, max: 100, kind: 'text', quality: 'title' },
  venue: { min: 2, max: 120, kind: 'place', quality: 'place' },
  address: { min: 5, max: 200, kind: 'place', quality: 'place' },
  orgName: { min: 2, max: 120, kind: 'place', quality: 'place' },
  campName: { min: 2, max: 120, kind: 'place', quality: 'place' },
  regNumber: { min: 2, max: 40, kind: 'code', quality: 'code' },
  shortText: { min: 0, max: 120, kind: 'text', quality: 'text' },
  longText: { min: 0, max: 500, kind: 'text', quality: 'text' },
  // rejection reasons, control-room notes and messages: real sentences
  reason: { min: 5, max: 300, kind: 'text', quality: 'text' },
  message: { min: 3, max: 280, kind: 'text', quality: 'text' },
  // short labels: a duty post, a session or menu item
  label: { min: 2, max: 80, kind: 'text', quality: 'title' },
  // SOS notes: only plain key-mashing is caught, and the alert is never blocked by it
  sosMessage: { min: 0, max: 300, kind: 'text', quality: 'lenient' },
};

/** Junk-text profile for a rule, by its kind when the rule names none. */
const QUALITY_BY_KIND = { name: 'name', place: 'place', code: 'code', text: 'text' };
const qualityOf = (r) => (r.quality === undefined ? QUALITY_BY_KIND[r.kind || 'text'] : r.quality);

const ruleOf = (rule) => (typeof rule === 'string' ? LIMITS[rule] : rule);

/** Removes characters a field never accepts and enforces the length limit while typing. */
export const cleanText = (value, rule) => {
  const r = ruleOf(rule);
  const k = KINDS[r.kind || 'text'];
  let s = String(value ?? '');
  if (k.strip) s = s.replace(k.strip, '');
  s = s.replace(/^\s+/, '');
  // no double spaces; free text keeps its line breaks (at most one blank line), other kinds stay on one line
  s = (r.kind || 'text') === 'text' ? s.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s{2,}/g, ' ');
  return s.slice(0, r.max);
};

/** Error message for a text field, or '' when valid. */
export const textError = (value, label, rule, { required = false } = {}) => {
  const r = ruleOf(rule);
  const v = String(value ?? '').trim();
  if (!v) return required ? `${label} is required` : '';
  if (v.length < (r.min || 0)) return `${label} needs at least ${r.min} characters`;
  if (v.length > r.max) return `${label} can be at most ${r.max} characters`;
  const k = KINDS[r.kind || 'text'];
  if (!k.re.test(v)) return (r.kind || 'text') === 'text' ? `${label} has a hidden control character. Retype it` : `${label} can contain ${k.hint}`;
  return textQualityError(v, label, qualityOf(r));
};

/** A rejection reason the applicant will read: at least 5 characters of real words. */
export const reasonError = (value, who = 'they') => {
  const v = String(value ?? '').trim();
  if (v.length < 5) return `Give a reason of at least 5 characters: ${who} will read it`;
  return textError(v, 'Reason', 'reason', { required: true });
};

/** Error for a list of names typed with commas ("Ramesh, Lata"), or ''. */
export const nameListError = (value, maxNames = Infinity) => {
  // punctuation at either end is ignored, as on the server ("-Raj" is Raj)
  const names = String(value ?? '').split(',').map((n) => n.trim().replace(/^[\s.'-]+|[\s.'-]+$/g, '')).filter(Boolean);
  if (names.length > maxNames) return `You entered ${names.length} names for ${maxNames} ${maxNames === 1 ? 'person' : 'people'}. Enter one name per person`;
  for (const [i, n] of names.entries()) {
    const err = textError(n, names.length > 1 ? `Name ${i + 1} ("${n.slice(0, 20)}")` : 'Name', 'personName');
    if (err) return err;
  }
  return '';
};

/** Error for a whole-number field kept as a string of digits. */
export const intError = (value, label, { min, max, required = false } = {}) => {
  const v = String(value ?? '').trim();
  if (!v) return required ? `${label} is required` : '';
  if (!/^-?\d+$/.test(v)) return `${label} must be a whole number`;
  const n = Number(v);
  if (n < min || n > max) return `${label} must be between ${min.toLocaleString('en-IN')} and ${max.toLocaleString('en-IN')}`;
  return '';
};

export const pinError = (value, { required = false } = {}) => {
  const v = String(value ?? '').trim();
  if (!v) return required ? 'PIN code is required' : '';
  if (!/^[1-9]\d{5}$/.test(v)) return v.length < 6 ? `PIN code needs 6 digits (you entered ${v.length})` : 'PIN code cannot start with 0';
  return '';
};

/** Phone error that allows an empty value for optional fields. */
export const optionalPhoneError = (countryCode, value, { required = false } = {}) => {
  if (!String(value ?? '').trim()) return required ? 'Enter a mobile number' : '';
  return phoneError(countryCode, value);
};

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const emailError = (value) => (value && !EMAIL_RE.test(String(value).trim()) ? 'Enter a valid email address, e.g. name@gmail.com' : '');

// ---------- Payment fields ----------

/** True for text that is clearly not a real name (WWWW, qwerty, xkcdfg, lalala); same rules as every name field. */
export const looksLikeGibberish = (value) => Boolean(textQualityError(String(value ?? '').trim(), 'Name', 'name'));

/** Payer's full name: letters only, at least two letters, and not gibberish. */
export const payerNameError = (value) => {
  const err = textError(value, 'Full name', 'personName', { required: true });
  if (err) return err;
  if ((String(value).match(/\p{L}/gu) || []).length < 2) return 'Enter your real name';
  if (looksLikeGibberish(value)) return 'This does not look like a real name. Enter your name as on your ID';
  return '';
};

/** UPI ID like name@okaxis: letters, digits and . _ - before @, and a bank handle of letters after it. */
export const UPI_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9]{1,63}$/;
export const upiIdError = (value) => {
  const v = String(value ?? '').trim();
  if (!v) return 'Enter your UPI ID';
  if (!v.includes('@')) return 'A UPI ID has an @, e.g. name@okaxis';
  if (!UPI_RE.test(v)) return 'Enter a valid UPI ID, e.g. name@okaxis (letters, numbers and . _ - only)';
  if (looksLikeGibberish(v.split('@')[1])) return "Check the part after @ (your bank's UPI handle, e.g. okaxis, ybl, paytm)";
  return '';
};

/** Card number: 16 digits that pass the Luhn checksum every real card number has. */
export const luhnOk = (digits) => {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
};
export const cardNumberError = (value) => {
  const d = String(value ?? '').replace(/\D/g, '');
  if (!d) return 'Enter your card number';
  if (d.length < 16) return `A card number has 16 digits (you entered ${d.length})`;
  if (!luhnOk(d)) return 'This card number is not valid. Check the digits';
  return '';
};

/** Expiry MM/YY: a real month, not in the past, at most 20 years ahead. */
export const expiryError = (value, now = new Date()) => {
  const m = /^(\d{2})\/(\d{2})$/.exec(String(value ?? ''));
  if (!m) return 'Enter the expiry as MM/YY';
  const month = Number(m[1]);
  const year = 2000 + Number(m[2]);
  if (month < 1 || month > 12) return 'The month must be 01 to 12';
  const thisYear = now.getFullYear();
  if (year < thisYear || (year === thisYear && month < now.getMonth() + 1)) return 'This card has expired';
  if (year > thisYear + 20) return 'Check the expiry year';
  return '';
};

export const cvvError = (value) => (/^\d{3}$/.test(String(value ?? '')) ? '' : 'The CVV is the 3 digits on the back of the card');

/** First non-empty message in a list, for blocking a submit. */
export const firstError = (...errors) => errors.find(Boolean) || '';
