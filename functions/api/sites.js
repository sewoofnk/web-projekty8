// GET  /api/sites – verejný zoznam pridaných a skrytých stránok
// POST /api/sites – zmena zoznamu, len správca (pozri _lib/auth.js)
// Dáta sú v KV (väzba SIGNUPS) pod kľúčom "_sites".
import { isAdmin } from '../_lib/auth.js';

const KEY = '_sites';
const headers = { 'Cache-Control': 'no-store' };
const reply = (data, status = 200) => Response.json(data, { status, headers });

async function load(env) {
  const data = await env.SIGNUPS.get(KEY, 'json');
  return { added: data?.added || [], hidden: data?.hidden || [] };
}

export async function onRequestGet({ env }) {
  return reply(await load(env));
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) {
    return reply({ error: 'Zlý kľúč alebo vypršané prihlásenie' }, 401);
  }
  const body = await request.json().catch(() => null);
  const action = body?.action;
  const data = await load(env);

  if (action === 'check') return reply(data);

  if (action === 'add') {
    const name = String(body.name || '').trim().slice(0, 60);
    const desc = String(body.desc || '').trim().slice(0, 300);
    let url = null;
    try { url = new URL(String(body.url || '').trim()); } catch {}
    if (!name || !url || !/^https?:$/.test(url.protocol)) {
      return reply({ error: 'Zadajte názov a platný odkaz (https://…)' }, 400);
    }
    if (data.added.some((s) => s.url === url.href)) {
      return reply({ error: 'Tento odkaz už je pridaný' }, 409);
    }
    data.added.push({ id: crypto.randomUUID(), name, desc, url: url.href });
  } else if (action === 'remove') {
    data.added = data.added.filter((s) => s.id !== body.id);
  } else if (action === 'hide' || action === 'show') {
    const name = String(body.name || '').slice(0, 60);
    data.hidden = data.hidden.filter((n) => n !== name);
    if (action === 'hide' && name) data.hidden.push(name);
  } else {
    return reply({ error: 'Neznáma akcia' }, 400);
  }

  await env.SIGNUPS.put(KEY, JSON.stringify(data));
  return reply(data);
}
