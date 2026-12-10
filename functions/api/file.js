// GET /api/file?id=ID – zdrojový kód nahranej stránky pre správcu (úprava a záloha).
// Je pod /api, lebo prihlasovacia cookie platí len tam. Posiela sa ako obyčajný text,
// aby sa nahraný kód nikdy nespustil s prihlásením správcu.
import { isAdmin } from '../_lib/auth.js';

export async function onRequestGet({ request, env }) {
  if (!(await isAdmin(request, env))) return new Response('Neprihlásený', { status: 401 });
  const id = new URL(request.url).searchParams.get('id') || '';
  const { value, metadata } = await env.SIGNUPS.getWithMetadata('_file:' + id, 'stream');
  if (!value) return new Response('Súbor sa nenašiel', { status: 404 });

  const file = metadata?.filename
    ? { html: value, filename: metadata.filename, size: metadata.size }
    : await new Response(value).json();

  const headers = {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Disposition': 'attachment',
    'Content-Security-Policy': 'sandbox',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
    'X-File-Name': encodeURIComponent(file.filename),
  };
  if (file.size) headers['X-File-Size'] = String(file.size);
  return new Response(file.html, { headers });
}
