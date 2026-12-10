// GET  /api/sites – verejný zoznam pridaných, upravených a skrytých stránok
// POST /api/sites – zmena zoznamu, len správca (pozri _lib/auth.js)
// Dáta sú v KV (väzba SIGNUPS) pod kľúčom "_sites".
import { isAdmin } from '../_lib/auth.js';

const KEY = '_sites';
const MAX_HTML = 1_000_000;
const FILE_URL = /^\/p\/([\w-]+)$/;
const STATUSES = ['active', 'soon', 'inactive'];
const headers = { 'Cache-Control': 'no-store' };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const text = (value, max) => String(value || '').trim().slice(0, max);

async function load(env) {
  const data = await env.SIGNUPS.get(KEY, 'json');
  return { added: data?.added || [], hidden: data?.hidden || [], edits: data?.edits || {}, order: data?.order || [] };
}

// Overí polia z formulára. Prázdne pole znamená "nezadané".
function fields(body) {
  const out = {
    name: text(body.name, 60),
    desc: text(body.desc, 300),
    url: text(body.url, 500),
    icon: text(body.icon, 16),
    color: /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : '',
    status: STATUSES.includes(body.status) ? body.status : '',
  };
  if (out.url && !FILE_URL.test(out.url)) {
    let url = null;
    try { url = new URL(out.url); } catch {}
    if (!url || !/^https?:$/.test(url.protocol)) return null;
    out.url = url.href;
  }
  return out;
}

// Uloží HTML do KV pod novým ID (zmena sa tak prejaví hneď) a vráti jeho adresu.
async function saveFile(env, body) {
  const id = crypto.randomUUID();
  let filename = text(body.filename, 80).replace(/[\\/"]/g, '') || 'stranka';
  if (!/\.html?$/i.test(filename)) filename += '.html';
  await env.SIGNUPS.put('_file:' + id, JSON.stringify({ html: body.html, filename }));
  return '/p/' + id;
}

// Zmaže súbory, na ktoré už žiadna stránka neodkazuje.
async function cleanup(env, before, data) {
  const used = new Set(urls(data));
  for (const url of before) {
    const match = FILE_URL.exec(url);
    if (match && !used.has(url)) await env.SIGNUPS.delete('_file:' + match[1]);
  }
}

const urls = (data) => [...data.added, ...Object.values(data.edits)].map((s) => s.url).filter(Boolean);

const badLink = () => reply({ error: 'Zadajte názov a platný odkaz (https://…)' }, 400);

// Verejnosť nedostane stránky, ktoré majú vypnuté „Na webe“.
export async function onRequestGet({ env }) {
  const data = await load(env);
  return reply({ ...data, added: data.added.filter((s) => !s.off) });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) {
    return reply({ error: 'Zlý kľúč alebo vypršané prihlásenie' }, 401);
  }
  const body = (await request.json().catch(() => null)) || {};
  const action = body.action;
  const data = await load(env);

  if (action === 'check') return reply(data);

  const before = urls(data);
  if (typeof body.html === 'string' && body.html.trim() && ['add', 'update', 'edit'].includes(action)) {
    if (body.html.length > MAX_HTML) return reply({ error: 'HTML je príliš veľké (najviac 1 MB)' }, 413);
    if (!text(body.name, 60) && action !== 'edit') return badLink();
    body.url = await saveFile(env, body);
  }

  if (action === 'add' || action === 'update') {
    const site = fields(body);
    if (!site || !site.name || !site.url) return badLink();
    if (data.added.some((s) => s.url === site.url && s.id !== body.id)) {
      return reply({ error: 'Tento odkaz už je pridaný' }, 409);
    }
    if (action === 'add') {
      data.added.push({ id: crypto.randomUUID(), ...site });
    } else {
      const index = data.added.findIndex((s) => s.id === body.id);
      if (index === -1) return reply({ error: 'Stránka sa nenašla' }, 404);
      const { off } = data.added[index];
      data.added[index] = { id: body.id, ...site, ...(off && { off }) };
    }
  } else if (action === 'edit') {
    // Úprava pôvodnej stránky z HTML: ukladajú sa len zmenené polia.
    const target = text(body.target, 60);
    const changes = fields(body);
    if (!target || !changes) return badLink();
    const kept = Object.fromEntries(Object.entries(changes).filter(([, v]) => v));
    if (Object.keys(kept).length) data.edits[target] = kept;
    else delete data.edits[target];
  } else if (action === 'remove') {
    data.added = data.added.filter((s) => s.id !== body.id);
  } else if (action === 'order') {
    // Poradie kariet: názvy pôvodných stránok a ID pridaných.
    if (!Array.isArray(body.order) || body.order.length > 300) return reply({ error: 'Neplatné poradie' }, 400);
    data.order = [...new Set(body.order.map((key) => text(key, 60)).filter(Boolean))];
  } else if (action === 'visibility') {
    // Pridaná stránka: vypnutie ju skryje, ale nezmaže.
    const found = data.added.find((s) => s.id === body.id);
    if (!found) return reply({ error: 'Stránka sa nenašla' }, 404);
    if (body.visible) delete found.off;
    else found.off = true;
  } else if (action === 'hide' || action === 'show') {
    const name = text(body.name, 60);
    data.hidden = data.hidden.filter((n) => n !== name);
    if (action === 'hide' && name) data.hidden.push(name);
  } else {
    return reply({ error: 'Neznáma akcia' }, 400);
  }

  await env.SIGNUPS.put(KEY, JSON.stringify(data));
  await cleanup(env, before, data);
  return reply(data);
}
