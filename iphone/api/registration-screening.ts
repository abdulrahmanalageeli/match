import { createHash, timingSafeEqual } from 'node:crypto';
import { screenRegistrations } from '../admin/server/registration-screening.ts';

// Rates waiting Luna registration interviews for staff (admin «فحص الطلب»). The member app calls it
// right after a new application is sent; a Vercel cron may call it too when CRON_SECRET is set.
// It runs here because this project holds the OpenAI key and the service role. Off only when
// WUDAYN_REGISTRATION_SCREENING_ENABLED is "false". A person still decides every application.
const PROJECT = 'https://wupkifqbwhhebwrgvwai.supabase.co';
const PUBLISHABLE_KEY = 'sb_publishable_A9VclBe-PMQEYVccvvkVhw_ZG0J_-lz';
const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

type Request = { method?: string; headers: Record<string, string | string[] | undefined> };
type Response = { setHeader(name: string, value: string): void; status(code: number): { end(): void; json(body: unknown): void } };

const same = (a: string, b: string) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/** Vercel's cron with this project's secret, or a signed-in member whose session Supabase confirms. */
async function allowed(auth: string, env: NodeJS.ProcessEnv) {
  if (env.CRON_SECRET && same(auth, 'Bearer ' + env.CRON_SECRET)) return true;
  if (!/^Bearer [A-Za-z0-9_.-]+$/.test(auth) || auth.length > 6000) return false;
  const response = await fetch(PROJECT + '/auth/v1/user', { headers: { apikey: PUBLISHABLE_KEY, Authorization: auth }, signal: AbortSignal.timeout(6000) }).catch(() => null);
  const user = response?.ok ? await response.json().catch(() => null) : null;
  return typeof user?.id === 'string';
}

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const env = process.env, auth = req.headers.authorization;
  if (typeof auth !== 'string' || !await allowed(auth, env)) return res.status(401).end();
  if (env.WUDAYN_REGISTRATION_SCREENING_ENABLED === 'false') return res.status(200).json({ enabled: false });
  const key = env.OPENAI_API_KEY, serviceKey = env.SUPABASE_SERVICE_ROLE_KEY, model = env.WUDAYN_SCREENING_MODEL || 'gpt-5.4-mini';
  if (env.VERCEL_ENV !== 'production' || !key || !serviceKey || !/^[A-Za-z0-9_.:-]{1,80}$/.test(model)) return res.status(503).end();
  try {
    // One applicant per call keeps the model call inside the function's time limit; the queue is
    // first come, first served, and each interview gets three attempts at most.
    return res.status(200).json({ enabled: true, ...await screenRegistrations({ endpoint: ENDPOINT, model, key, project: PROJECT, serviceKey }, fetch, 1) });
  } catch { return res.status(503).end(); }
}
