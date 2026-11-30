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

export async function isAdmin(request, env) {
  if (!env.ADMIN_KEY) return false;
  if (request.headers.get('X-Admin-Key') === env.ADMIN_KEY) return true;
  const token = cookieToken(request);
  if (!token) return false;
  const session = await env.SIGNUPS.get(await sessionKey(token), 'json');
  // Po zrušení prístupového kľúča prestanú platiť aj jeho relácie.
  return !!session && (await loadPasskeys(env)).some((k) => k.id === session.id);
}
