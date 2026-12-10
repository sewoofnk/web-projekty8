// POST /api/image – uloží obrázok ukážky (zmenšený už v prehliadači). Len správca.
import { isAdmin } from '../_lib/auth.js';

const MAX = 700 * 1024;
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

// Typ sa určuje z obsahu, nie z hlavičky od klienta.
function imageType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'image/webp';
  return null;
}

export async function onRequestPost({ request, env }) {
  if (!(await isAdmin(request, env))) return reply({ error: 'Zlý kľúč alebo vypršané prihlásenie' }, 401);
  if (Number(request.headers.get('Content-Length')) > MAX) return reply({ error: 'Obrázok je príliš veľký' }, 413);
  const bytes = new Uint8Array(await request.arrayBuffer());
  const type = imageType(bytes);
  if (!type || bytes.length > MAX) return reply({ error: 'Toto nie je podporovaný obrázok' }, 400);
  const id = crypto.randomUUID();
  await env.SIGNUPS.put('_img:' + id, bytes, { metadata: { type } });
  return reply({ url: '/img/' + id });
}
