// POST /api/hit – anonymné počítadlo: návšteva stránky alebo otvorenie projektu.
// Bez cookies a bez IP adries, len počty po dňoch za posledných 30 dní.
import { isAdmin, cookieToken } from '../_lib/auth.js';

const DAYS = 30;
const MAX_WRITES = 400; // denný strop, aby boti nevyčerpali zápisy do KV (potrebuje ich aj admin)
const done = () => new Response(null, { status: 204 });

export async function onRequestPost({ request, env }) {
  if (request.headers.get('Origin') !== new URL(request.url).origin) return done();
  if (cookieToken(request) && (await isAdmin(request, env))) return done(); // vlastné návštevy sa nerátajú
  const body = (await request.json().catch(() => null)) || {};
  const name = String(body.name || '').trim().slice(0, 60);

  const stats = (await env.SIGNUPS.get('_stats', 'json')) || { days: {} };
  const today = new Date().toISOString().slice(0, 10);
  const day = (stats.days[today] ||= { visits: 0, writes: 0, opens: {} });
  if (day.writes >= MAX_WRITES) return done();
  day.writes++;
  if (!name) day.visits++;
  else if (Object.hasOwn(day.opens, name) || Object.keys(day.opens).length < 60) {
    day.opens[name] = (Object.hasOwn(day.opens, name) ? day.opens[name] : 0) + 1;
  }
  for (const date of Object.keys(stats.days).sort().slice(0, -DAYS)) delete stats.days[date];
  await env.SIGNUPS.put('_stats', JSON.stringify(stats));
  return done();
}
