// GET /img/ID – obrázok ukážky projektu. Nový obrázok má vždy nové ID, preto sa dá dlho kešovať.
export async function onRequestGet({ params, env }) {
  const { value, metadata } = await env.SIGNUPS.getWithMetadata('_img:' + params.id, 'stream');
  if (!value) return new Response('Obrázok sa nenašiel', { status: 404 });
  return new Response(value, {
    headers: {
      'Content-Type': metadata?.type || 'image/jpeg',
      'Content-Security-Policy': "default-src 'none'",
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
  });
}
