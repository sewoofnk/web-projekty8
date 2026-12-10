// GET /p/ID – otvorí HTML stránku z adminu. /p/ID?download vydá súbor len správcovi (úprava v admine).
// Stránka beží v "sandboxe" (cudzí pôvod), takže jej skripty sa nedostanú k prihláseniu správcu.
import { isAdmin } from '../_lib/auth.js';

// Stránka s vypnutým „Na webe“ sa neotvorí ani cez priamy odkaz (okrem správcu).
async function isOff(env, id) {
  const data = await env.SIGNUPS.get('_sites', 'json');
  const url = '/p/' + id;
  return !!data && ((data.added || []).some((s) => s.url === url && s.off) ||
    (data.trash || []).some((s) => s.url === url) ||
    Object.entries(data.edits || {}).some(([name, s]) => s.url === url && (data.hidden || []).includes(name)));
}

export async function onRequestGet({ request, params, env }) {
  const { value, metadata } = await env.SIGNUPS.getWithMetadata('_file:' + params.id, 'stream');
  const admin = !!value && (await isAdmin(request, env));
  if (!value || (!admin && (await isOff(env, params.id)))) {
    return new Response('Stránka sa nenašla', { status: 404 });
  }

  // Nové súbory sú uložené priamo (názov je v metadátach), staršie ako JSON { html, filename }.
  const file = metadata?.filename
    ? { html: value, filename: metadata.filename, size: metadata.size }
    : await new Response(value).json();

  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
  if (admin && new URL(request.url).searchParams.has('download')) {
    if (file.size) headers['X-File-Size'] = String(file.size);
    headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`;
  }
  return new Response(file.html, { headers });
}
