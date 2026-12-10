// GET  /api/sites – verejný zoznam pridaných, upravených a skrytých stránok
// POST /api/sites – zmena zoznamu, len správca (pozri _lib/auth.js)
// Dáta sú v KV (väzba SIGNUPS) pod kľúčom "_sites".
import { isAdmin } from '../_lib/auth.js';

const KEY = '_sites';
const FILE_URL = /^\/p\/([\w-]+)$/;
const IMAGE_URL = /^\/img\/([\w-]+)$/;
const STATUSES = ['active', 'soon', 'inactive'];
const TRASH_MS = 30 * 24 * 3600 * 1000; // vymazané stránky ostávajú v koši 30 dní
const headers = { 'Cache-Control': 'no-store' };
const reply = (data, status = 200) => Response.json(data, { status, headers });
const text = (value, max) => String(value || '').trim().slice(0, max);

const parse = (data) => ({ added: data?.added || [], hidden: data?.hidden || [], edits: data?.edits || {}, order: data?.order || [],
    // featured: null = predvolený výber veľkých panelov
    featured: data?.featured || null, trash: (data?.trash || []).filter((s) => Date.now() - s.deletedAt < TRASH_MS) });
const load = async (env) => parse(await env.SIGNUPS.get(KEY, 'json'));

// Overí polia z formulára. Prázdne pole znamená "nezadané".
function fields(body) {
  const out = {
    name: text(body.name, 60),
    desc: text(body.desc, 300),
    url: text(body.url, 500),
    icon: text(body.icon, 16),
    color: /^#[0-9a-f]{6}$/i.test(body.color) ? body.color : '',
    status: STATUSES.includes(body.status) ? body.status : '',
    image: IMAGE_URL.test(body.image) ? body.image : '',
  };
  if (out.url && !FILE_URL.test(out.url)) {
    let url = null;
    try { url = new URL(out.url); } catch {}
    if (!url || !/^https?:$/.test(url.protocol)) return null;
    out.url = url.href;
  }
  return out;
}

// Zmaže súbory a obrázky, na ktoré už nič neodkazuje (ani kôš).
async function cleanup(env, before, data) {
  const used = new Set(urls(data));
  for (const url of before) {
    if (used.has(url)) continue;
    const file = FILE_URL.exec(url);
    const image = IMAGE_URL.exec(url);
    if (file) await env.SIGNUPS.delete('_file:' + file[1]);
    if (image) await env.SIGNUPS.delete('_img:' + image[1]);
  }
}

const urls = (data) => [...data.added, ...Object.values(data.edits), ...(data.trash || [])]
  .flatMap((s) => [s.url, s.image]).filter(Boolean);

const badLink = () => reply({ error: 'Zadajte názov a platný odkaz (https://…)' }, 400);

// Verejnosť nedostane stránky, ktoré majú vypnuté „Na webe“.
export async function onRequestGet({ env }) {
  const { trash, ...data } = await load(env);
  return reply({ ...data, added: data.added.filter((s) => !s.off) });
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) {
    return reply({ error: 'Zlý kľúč alebo vypršané prihlásenie' }, 401);
  }
  const body = (await request.json().catch(() => null)) || {};
  const action = body.action;
  const stored = await env.SIGNUPS.get(KEY, 'json');
  const data = parse(stored);

  if (action === 'check') return reply(data);
  if (action === 'stats') return reply((await env.SIGNUPS.get('_stats', 'json')) || { days: {} });

  // Vrátane položiek, ktorým v koši práve vypršal čas – ich súbory sa potom zmažú.
  const before = urls({ added: [], edits: {}, ...stored });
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
    const found = data.added.find((s) => s.id === body.id);
    if (!found) return reply({ error: 'Stránka sa nenašla' }, 404);
    data.added = data.added.filter((s) => s !== found);
    data.trash.push({ ...found, deletedAt: Date.now() });
  } else if (action === 'restore') {
    const found = data.trash.find((s) => s.id === body.id);
    if (!found) return reply({ error: 'V koši sa nenašla' }, 404);
    if (data.added.some((s) => s.url === found.url)) return reply({ error: 'Tento odkaz už je pridaný' }, 409);
    data.trash = data.trash.filter((s) => s !== found);
    const { deletedAt, ...site } = found;
    data.added.push(site);
  } else if (action === 'purge') {
    data.trash = data.trash.filter((s) => s.id !== body.id);
  } else if (action === 'featured') {
    if (!Array.isArray(body.featured) || body.featured.length > 12) return reply({ error: 'Vo výbere môže byť najviac 12 projektov' }, 400);
    data.featured = [...new Set(body.featured.map((key) => text(key, 60)).filter(Boolean))];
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
