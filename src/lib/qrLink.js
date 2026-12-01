/**
 * What a QR image holds: a web link to /v/<code>. A phone's normal camera opens it and
 * sees whose pass it is (pages/QrView.jsx); the gate scanner sends the same text to the
 * server, which reads the code inside it. Passing an existing link returns it unchanged.
 */
export const qrLink = (code) => {
  if (!code || /^https?:\/\//i.test(code)) return code;
  const site = (import.meta.env.VITE_SITE_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/+$/, '');
  return `${site}/v/${encodeURIComponent(code)}`;
};
