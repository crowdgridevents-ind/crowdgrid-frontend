/**
 * Scroll memory for Back and Forward.
 *
 * The browser's own restoration runs before a lazily loaded page and its data are on screen, so
 * the page is still short and the position is clamped (it lands at the bottom or the top). Instead
 * the app turns that off, remembers the position of every history entry itself (by React Router's
 * location.key, kept in sessionStorage so a reload keeps it too), and puts it back once the page
 * has grown tall enough.
 */
const STORE = 'cg_scroll';
const MAX_ENTRIES = 60;
const WAIT_MS = 2500; // give lazy pages and their data this long to reach the saved height

let positions = null;
const load = () => {
  if (positions) return positions;
  try {
    positions = JSON.parse(sessionStorage.getItem(STORE) || '{}') || {};
  } catch {
    positions = {};
  }
  return positions;
};
const persist = () => {
  try {
    const keys = Object.keys(positions);
    if (keys.length > MAX_ENTRIES) keys.slice(0, keys.length - MAX_ENTRIES).forEach((k) => delete positions[k]);
    sessionStorage.setItem(STORE, JSON.stringify(positions));
  } catch {
    // private mode or storage full: the in-memory copy still works for this tab
  }
};

export const manualRestoration = () => {
  try {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
  } catch {
    // older browsers: nothing to switch off
  }
};

export const savedPosition = (key) => load()[key];

/** Remembers the scroll position of the page `key` while it is on screen. Returns a cleanup. */
export const trackPosition = (key) => {
  load();
  let frame = 0;
  const save = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      delete positions[key]; // re-add so the newest entries are kept when trimming
      positions[key] = Math.round(window.scrollY);
      persist();
    });
  };
  window.addEventListener('scroll', save, { passive: true });
  return () => {
    window.removeEventListener('scroll', save);
    cancelAnimationFrame(frame);
  };
};

/**
 * Scrolls back to `y` as soon as the page is tall enough (or after WAIT_MS, as far as it can).
 * Stops if the person starts scrolling themselves. Returns a cleanup.
 */
export const restorePosition = (y) => {
  let timer = 0;
  let stopped = false;
  const started = Date.now();
  const stop = () => {
    stopped = true;
    clearTimeout(timer);
    ['wheel', 'touchstart', 'keydown'].forEach((e) => window.removeEventListener(e, stop));
  };
  ['wheel', 'touchstart', 'keydown'].forEach((e) => window.addEventListener(e, stop, { passive: true }));
  const attempt = () => {
    if (stopped) return;
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (room >= y || Date.now() - started > WAIT_MS) {
      window.scrollTo(0, Math.min(y, Math.max(room, 0)));
      stop();
      return;
    }
    timer = setTimeout(attempt, 60); // wait at the top for the page to fill in, then jump once
  };
  attempt();
  return stop;
};
