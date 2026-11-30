// POST /api/auth – prihlásenie správcu prístupovým kľúčom (WebAuthn).
// Akcie: challenge, login, logout; register a reset len pre prihláseného správcu.
import { b64u, unb64u, sha256, isAdmin, cookieToken, sessionKey, loadPasskeys } from '../_lib/auth.js';

// Jednorazové nastavenie prvého zariadenia cez odkaz /admin#setup=KÓD.
// V repozitári je len odtlačok kódu; po prvom použití alebo po termíne neplatí.
const SETUP = { hash: 'SMRC3HWNXbzHln2WUiV17rU25H1jVoOY-q7sXfIzHMw', until: 1796155372991 };

async function validSetup(env, request) {
  const code = request.headers.get('X-Setup-Code');
  if (!code || Date.now() > SETUP.until || b64u(await sha256(code)) !== SETUP.hash) return false;
  return (await env.SIGNUPS.get('_setup_used')) !== SETUP.hash;
}

const SESSION_SECONDS = 7 * 24 * 3600;
const CHALLENGE_MS = 5 * 60 * 1000;
const ALGS = {
  '-7': { importAs: { name: 'ECDSA', namedCurve: 'P-256' }, verifyAs: { name: 'ECDSA', hash: 'SHA-256' } },
  '-257': { importAs: { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, verifyAs: 'RSASSA-PKCS1-v1_5' },
};

const reply = (data, status = 200, extra = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...extra } });
const cookie = (value, maxAge) =>
  `admin=${value}; Path=/api; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

// Výzva sa neukladá, je podpísaná cez HMAC – neprihlásení tak nič nezapisujú do KV.
async function hmac(env, text) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(env.ADMIN_KEY),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(await crypto.subtle.sign('HMAC', key, enc.encode(text)));
}

async function newChallenge(env) {
  const text = `${Date.now()}.${b64u(crypto.getRandomValues(new Uint8Array(16)))}`;
  return b64u(new TextEncoder().encode(`${text}.${await hmac(env, text)}`));
}

// Overí, že odpoveď prehliadača patrí tejto stránke a našej čerstvej výzve.
async function checkClientData(env, request, bytes, type) {
  const data = JSON.parse(new TextDecoder().decode(bytes));
  const [time, random, mac] = new TextDecoder().decode(unb64u(data.challenge)).split('.');
  if (data.type !== type || data.origin !== new URL(request.url).origin) throw new Error('origin');
  if (mac !== (await hmac(env, `${time}.${random}`)) || Date.now() - Number(time) > CHALLENGE_MS) {
    throw new Error('challenge');
  }
  return '_used:' + random;
}

// ECDSA podpis z prehliadača je v DER, Web Crypto chce r||s.
function derToRaw(der) {
  const out = new Uint8Array(64);
  let i = 2;
  for (const offset of [0, 32]) {
    const length = der[i + 1];
    let part = der.slice(i + 2, i + 2 + length);
    while (part.length > 32) part = part.slice(1);
    out.set(part, offset + 32 - part.length);
    i += 2 + length;
  }
  return out;
}

async function login(env, request, body) {
  const passkey = (await loadPasskeys(env)).find((k) => k.id === body.id);
  if (!passkey) throw new Error('unknown');

  const clientData = unb64u(body.clientDataJSON);
  const used = await checkClientData(env, request, clientData, 'webauthn.get');
  if (await env.SIGNUPS.get(used)) throw new Error('replay');

  const authData = unb64u(body.authenticatorData);
  const rpIdHash = await sha256(new URL(request.url).hostname);
  if (b64u(authData.slice(0, 32)) !== b64u(rpIdHash)) throw new Error('rp');
  if ((authData[32] & 0x05) !== 0x05) throw new Error('user'); // prítomný aj overený

  const alg = ALGS[passkey.alg];
  const key = await crypto.subtle.importKey('spki', unb64u(passkey.publicKey), alg.importAs, false, ['verify']);
  const signed = new Uint8Array([...authData, ...(await sha256(clientData))]);
  let signature = unb64u(body.signature);
  if (passkey.alg === -7) signature = derToRaw(signature);
  if (!(await crypto.subtle.verify(alg.verifyAs, key, signature, signed))) throw new Error('signature');

  await env.SIGNUPS.put(used, '1', { expirationTtl: 600 });
  return startSession(env, passkey.id);
}

async function startSession(env, id) {
  const token = b64u(crypto.getRandomValues(new Uint8Array(32)));
  await env.SIGNUPS.put(await sessionKey(token), JSON.stringify({ id }),
    { expirationTtl: SESSION_SECONDS });
  return reply({ ok: true }, 200, { 'Set-Cookie': cookie(token, SESSION_SECONDS) });
}

export async function onRequestPost({ request, env }) {
  if (!env.ADMIN_KEY) return reply({ error: 'V Cloudflare chýba ADMIN_KEY' }, 500);
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return reply({ error: 'Cudzí pôvod' }, 403);
  const body = (await request.json().catch(() => null)) || {};

  if (body.action === 'challenge') {
    return reply({ challenge: await newChallenge(env), ids: (await loadPasskeys(env)).map((k) => k.id) });
  }
  if (body.action === 'login') {
    try {
      return await login(env, request, body);
    } catch {
      return reply({ error: 'Prihlásenie sa nepodarilo' }, 401);
    }
  }
  if (body.action === 'logout') {
    const token = cookieToken(request);
    if (token) await env.SIGNUPS.delete(await sessionKey(token));
    return reply({ ok: true }, 200, { 'Set-Cookie': cookie('', 0) });
  }

  const setup = body.action === 'register' && (await validSetup(env, request));
  if (!setup && !(await isAdmin(request, env))) {
    return reply({ error: 'Najprv sa prihláste (alebo odkaz už neplatí)' }, 401);
  }

  if (body.action === 'register') {
    try {
      await checkClientData(env, request, unb64u(body.clientDataJSON), 'webauthn.create');
      await crypto.subtle.importKey('spki', unb64u(body.publicKey), ALGS[body.alg].importAs, false, ['verify']);
    } catch {
      return reply({ error: 'Kľúč sa nepodarilo uložiť' }, 400);
    }
    const keys = (await loadPasskeys(env)).filter((k) => k.id !== body.id);
    keys.push({ id: String(body.id), publicKey: body.publicKey, alg: Number(body.alg) });
    await env.SIGNUPS.put('_passkeys', JSON.stringify(keys));
    if (!setup) return reply({ ok: true });
    await env.SIGNUPS.put('_setup_used', SETUP.hash);
    return startSession(env, String(body.id));
  }
  if (body.action === 'reset') {
    await env.SIGNUPS.delete('_passkeys');
    return reply({ ok: true });
  }
  return reply({ error: 'Neznáma akcia' }, 400);
}
