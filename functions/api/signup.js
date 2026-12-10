// POST /api/signup  (telo: email=...) – uloží e-mail zo sťahovania do KV (väzba SIGNUPS)
import { overLimit, countAttempt } from '../_lib/auth.js';

export async function onRequestPost({ request, env }) {
  // Najviac 5 e-mailov za hodinu z jednej adresy, aby boti nezaplnili úložisko.
  if (await overLimit(request, env, 'signup', 5)) {
    return Response.json({ ok: false, error: 'Priveľa pokusov, skúste neskôr' }, { status: 429 });
  }
  const form = await request.formData().catch(() => null);
  const email = String(form?.get('email') || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return Response.json({ ok: false, error: 'Neplatný e-mail' }, { status: 400 });
  }
  await countAttempt(request, env, 'signup', 3600);
  await env.SIGNUPS.put(email, JSON.stringify({ email, date: new Date().toISOString() }));
  return Response.json({ ok: true });
}
