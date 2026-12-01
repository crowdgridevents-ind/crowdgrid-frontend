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

const API = axios.create({ baseURL: resolveBaseUrl(), timeout: 15000 });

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

export default API;
