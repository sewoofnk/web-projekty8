// Prihlásenie správcu: ADMIN_KEY alebo relácia vytvorená prístupovým kľúčom (passkey).
const enc = new TextEncoder();

export const b64u = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const unb64u = (s) =>
  Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
export const sha256 = async (data) =>
  new Uint8Array(await crypto.subtle.digest('SHA-256', typeof data === 'string' ? enc.encode(data) : data));

export const cookieToken = (request) =>
  /(?:^|;\s*)admin=([\w-]+)/.exec(request.headers.get('Cookie') || '')?.[1];
export const sessionKey = async (token) => '_session:' + b64u(await sha256(token));
export const loadPasskeys = async (env) => (await env.SIGNUPS.get('_passkeys', 'json')) || [];

// Počítadlo na IP adresu. Vráti true, keď už v danom okne nie je voľný pokus.
// Po dosiahnutí limitu sa nič nezapisuje, takže boti nevyčerpajú zápisy do KV.
const counterKey = (request, name) => `_limit:${name}:${request.headers.get('CF-Connecting-IP') || 'neznama'}`;
export async function overLimit(request, env, name, max) {
  return Number(await env.SIGNUPS.get(counterKey(request, name))) >= max;
}
export async function countAttempt(request, env, name, seconds) {
  const key = counterKey(request, name);
  const count = Number(await env.SIGNUPS.get(key)) || 0;
  await env.SIGNUPS.put(key, String(count + 1), { expirationTtl: seconds });
}

// Overí ADMIN_KEY. Po 10 zlých pokusoch sa adresa na 15 minút zablokuje (hádanie kľúča botom).
export async function isKey(request, env, given) {
  if (!env.ADMIN_KEY || !given) return false;
  if (await overLimit(request, env, 'kluc', 10)) return false;
  if (given === env.ADMIN_KEY) return true;
  await countAttempt(request, env, 'kluc', 900);
  return false;
}

export async function isAdmin(request, env) {
  if (!env.ADMIN_KEY) return false;
  const given = request.headers.get('X-Admin-Key');
  if (given && (await isKey(request, env, given))) return true;
  const token = cookieToken(request);
  if (!token) return false;
  const session = await env.SIGNUPS.get(await sessionKey(token), 'json');
  // Po zrušení prístupového kľúča prestanú platiť aj jeho relácie.
  return !!session && (await loadPasskeys(env)).some((k) => k.id === session.id);
}
