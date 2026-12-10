// POST /api/upload – uloží HTML súbor (do 25 MB) do KV a vráti jeho adresu. Len správca.
// Telo požiadavky je priamo súbor a posiela sa do KV prúdom, takže ani veľký súbor nezaťaží funkciu.
import { isAdmin } from '../_lib/auth.js';

const MAX = 25 * 1024 * 1024; // najviac, čo KV uloží do jednej hodnoty
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return reply({ error: 'Zlý kľúč alebo vypršané prihlásenie' }, 401);

  const size = Number(request.headers.get('Content-Length'));
  if (!size || !request.body) return reply({ error: 'Súbor je prázdny' }, 400);
  if (size > MAX) return reply({ error: 'HTML je príliš veľké (najviac 25 MB)' }, 413);

  let filename = '';
  try { filename = decodeURIComponent(request.headers.get('X-Filename') || ''); } catch {}
  filename = filename.trim().slice(0, 80).replace(/[\\/"]/g, '') || 'stranka';
  if (!/\.html?$/i.test(filename)) filename += '.html';

  const id = crypto.randomUUID();
  await env.SIGNUPS.put('_file:' + id, request.body, { metadata: { filename, size } });
  return reply({ url: '/p/' + id });
}
