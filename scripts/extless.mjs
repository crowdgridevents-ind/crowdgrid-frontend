// Lets plain Node load the app's Vite-style imports ("./phone" -> "./phone.js") for script tests.
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); }
  catch (e) { if (spec.startsWith('.') && !/\\.[cm]?jsx?$/.test(spec)) return next(spec + '.js', ctx); throw e; }
}`));
