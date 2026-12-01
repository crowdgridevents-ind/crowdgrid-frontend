import axios from 'axios';
import { isSaveAction, scrollAfterAction } from './scrollTop';

// Ensure baseURL always ends with /api when an absolute URL is specified
export const resolveBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL;
  if (!envUrl) return '/api';
  const clean = envUrl.trim().replace(/\/+$/, '');
  return clean.endsWith('/api') ? clean : `${clean}/api`;
};

/**
 * Full address of a file served by the API server, e.g. a missing-person photo
 * ("/api/lost-found/photos/<id>"). In production the API lives on another host
 * (Render) than the website (Vercel), so a bare "/api/..." path would point at Vercel.
 */
export const assetUrl = (path) => {
  if (!path || /^https?:\/\//i.test(path)) return path;
  const origin = resolveBaseUrl().replace(/\/api$/, '');
  return `${origin}${path.startsWith('/') ? path : `/${path}`}`;
};

// 45 s: on the free plan a sleeping server takes up to about a minute to wake, and a
// request that waits is better than one that fails at 15 s and has to be repeated.
const API = axios.create({ baseURL: resolveBaseUrl(), timeout: 45000 });

API.interceptors.request.use((req) => {
  const token = localStorage.getItem('cg_token');
  if (token) req.headers.Authorization = `Bearer ${token}`;
  return req;
});

API.interceptors.response.use(
  (res) => {
    if (
      typeof res.data === 'string' &&
      (res.data.trim().startsWith('<!DOCTYPE') || res.data.trim().startsWith('<html'))
    ) {
      const err = new Error('Invalid API response format (HTML received instead of JSON)');
      err.response = res;
      return Promise.reject(err);
    }
    // something was saved (booked, cancelled, sent): bring the page back to the top
    if (isSaveAction(res.config)) scrollAfterAction();
    // any change can move seat and bed counts: the next events list is read fresh
    if ((res.config?.method || 'get').toLowerCase() !== 'get') clearEventsCache();
    return res;
  },
  (err) => {
    const url = err.config?.url || '';
    if (err.response?.status === 401 && !url.startsWith('/auth/')) {
      window.dispatchEvent(new Event('cg:unauthorized'));
    }
    if (err.response?.status === 403 && err.response.data?.code === 'PASSWORD_CHANGE_REQUIRED') {
      window.dispatchEvent(new Event('cg:password-required'));
    }
    return Promise.reject(err);
  }
);

export const errorMessage = (err) => {
  if (err?.response?.data?.message) return err.response.data.message;
  // Free hosting sleeps when idle: the first request can time out or hit a gateway page
  const status = err?.response?.status;
  if (err?.code === 'ECONNABORTED') {
    return 'The server took too long to answer: it may be waking up, or the internet is slow. Please try again.';
  }
  if ([502, 503, 504].includes(status) || /HTML received/.test(err?.message || '')) {
    return 'The server is starting up (this can take up to a minute). Please try again shortly.';
  }
  if (err?.request && !err?.response) return 'No connection. Check your internet and try again.';
  return 'Something went wrong. Please try again.';
};

/*
 * The public events list (GET /events, with or without ?kind=) is read on almost every page.
 * It is shared instead of fetched again each time:
 *   - fresh for 20 s: answered from memory, no request;
 *   - requests made at the same moment share one network call;
 *   - on a new visit the last list (up to 10 minutes old) is shown at once from this
 *     browser's storage while a fresh copy loads in the background.
 * Any successful change (POST, PATCH, DELETE...) clears it. Bookings are always checked live
 * by the server, so a count shown here can only be briefly out of date, never oversold.
 */
const EVENTS_FRESH_MS = 20 * 1000;
const EVENTS_KEEP_MS = 10 * 60 * 1000;
const EVENTS_STORE = 'cg_events_cache_v1';
const eventsCache = new Map(); // params key -> { at, data } | { promise }

const readStore = () => {
  try { return JSON.parse(localStorage.getItem(EVENTS_STORE) || '{}'); } catch { return {}; }
};
const writeStore = (key, at, data) => {
  try { localStorage.setItem(EVENTS_STORE, JSON.stringify({ ...readStore(), [key]: { at, data } })); } catch { /* storage full or blocked: memory cache still works */ }
};
export function clearEventsCache() {
  eventsCache.clear();
  try { localStorage.removeItem(EVENTS_STORE); } catch { /* ignore */ }
}
const copy = (data) => (typeof structuredClone === 'function' ? structuredClone(data) : JSON.parse(JSON.stringify(data)));

const rawGet = API.get.bind(API);
API.get = (url, config) => {
  const params = config?.params;
  const plain = url === '/events' && (!config || Object.keys(config).every((k) => k === 'params'));
  if (!plain) return rawGet(url, config);
  const key = JSON.stringify(params || {});
  const fetchFresh = () => {
    const promise = rawGet(url, config).then(
      (res) => {
        const at = Date.now();
        eventsCache.set(key, { at, data: res.data });
        writeStore(key, at, res.data);
        return res;
      },
      (err) => {
        eventsCache.delete(key);
        throw err;
      }
    );
    eventsCache.set(key, { promise });
    return promise;
  };
  const hit = eventsCache.get(key);
  if (hit?.promise) return hit.promise.then((res) => ({ ...res, data: copy(res.data) }));
  if (hit && Date.now() - hit.at < EVENTS_FRESH_MS) return Promise.resolve({ data: copy(hit.data), status: 200, cached: true });
  const stored = readStore()[key];
  if (!hit && stored && Date.now() - stored.at < EVENTS_KEEP_MS) {
    // show the last list at once, refresh it in the background for the next read
    eventsCache.set(key, { at: stored.at, data: stored.data });
    fetchFresh().catch(() => {});
    return Promise.resolve({ data: copy(stored.data), status: 200, cached: true });
  }
  return fetchFresh().then((res) => ({ ...res, data: copy(res.data) }));
};

export default API;
