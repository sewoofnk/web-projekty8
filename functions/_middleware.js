// Beží pred každou požiadavkou: odmietne známych botov a pridá bezpečnostné hlavičky.
// Vyhľadávače (Google, Bing) a náhľady odkazov na sociálnych sieťach ostávajú povolené.
const BOTS = new RegExp([
  // zberače pre AI
  'gptbot', 'chatgpt-user', 'oai-searchbot', 'claudebot', 'claude-web', 'anthropic-ai', 'ccbot', 'perplexitybot',
  'bytespider', 'amazonbot', 'meta-externalagent', 'cohere-ai', 'diffbot', 'omgili', 'imagesiftbot', 'youbot',
  // hromadné prehľadávače
  'ahrefsbot', 'semrushbot', 'mj12bot', 'dotbot', 'petalbot', 'dataforseobot', 'blexbot', 'barkrowler',
  // sťahovacie nástroje a automatizované prehliadače
  'curl/', 'wget', 'python', 'scrapy', 'httrack', 'go-http-client', 'libwww', 'okhttp', 'java/', 'aiohttp',
  'axios', 'node-fetch', '^node$', 'undici', 'headlesschrome', 'phantomjs', 'puppeteer', 'playwright', 'selenium',
].join('|'), 'i');

const PRIVATE = /^\/(admin(\.html)?|api\/(auth|upload|signups|file|image))\/?$/i;

export async function onRequest({ request, next }) {
  const agent = request.headers.get('User-Agent') || '';
  const secret = PRIVATE.test(new URL(request.url).pathname);

  // Do správy sa dostane len to, čo sa hlási ako bežný prehliadač.
  if (!agent || BOTS.test(agent) || (secret && !agent.startsWith('Mozilla/'))) {
    return new Response('Prístup pre automatizované nástroje nie je povolený.', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const response = await next();
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', secret ? 'DENY' : 'SAMEORIGIN');
  headers.set('X-Robots-Tag', secret ? 'noindex, nofollow, noarchive' : 'noai, noimageai');
  if (secret) headers.append('Content-Security-Policy', "frame-ancestors 'none'");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}
