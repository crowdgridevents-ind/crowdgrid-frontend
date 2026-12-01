/**
 * After something is saved (a booking, a cancellation, a form sent, an item added to the
 * cart) the page goes back to the top, so the result is not left half off screen.
 * Plain clicks (tabs, filters, opening things) do not move the page.
 */
const reduceMotion = () => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export const scrollToTop = () => window.scrollTo({ top: 0, behavior: reduceMotion() ? 'auto' : 'smooth' });

let pending = 0;
/** Waits for React to draw the new state, then scrolls up once (several saves in a row scroll once). */
export const scrollAfterAction = () => {
  if (typeof window === 'undefined') return;
  clearTimeout(pending);
  pending = setTimeout(() => requestAnimationFrame(scrollToTop), 60);
};

// Saves that must not move the page: the gate scanner keeps its camera in view,
// and the Razorpay call opens a payment window on top of the page.
const KEEP_SCROLL = [/^\/passes\/scan$/, /\/razorpay$/];
const SAVES = ['post', 'put', 'patch', 'delete'];

/** True when a successful API call changed data and the page should go to the top. */
export const isSaveAction = (config = {}) => {
  if (config.keepScroll) return false;
  if (!SAVES.includes(String(config.method || 'get').toLowerCase())) return false;
  const url = String(config.url || '').split('?')[0];
  return !KEEP_SCROLL.some((re) => re.test(url));
};
