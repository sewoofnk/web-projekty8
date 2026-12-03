// GET /p/ID – otvorí HTML stránku z adminu, /p/ID?download ju stiahne ako súbor.
// Stránka beží v "sandboxe" (cudzí pôvod), takže jej skripty sa nedostanú k prihláseniu správcu.
export async function onRequestGet({ request, params, env }) {
  const file = await env.SIGNUPS.get('_file:' + params.id, 'json');
  if (!file) return new Response('Stránka sa nenašla', { status: 404 });

  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': 'sandbox allow-scripts allow-forms allow-popups allow-modals allow-downloads',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  };
  if (new URL(request.url).searchParams.has('download')) {
    headers['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`;
  }
  return new Response(file.html, { headers });
}
