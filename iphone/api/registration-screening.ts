import { createHash, timingSafeEqual } from 'node:crypto';
import { screenRegistrations } from '../admin/server/registration-screening.ts';

// Scheduled worker for the registration interview rubric, run in the member app's project because
// it already holds the OpenAI key and the service role (admin/api/registration-screening.ts stays off).
// On unless WUDAYN_REGISTRATION_SCREENING_ENABLED is "false". A person still decides every application.
const PROJECT = 'https://wupkifqbwhhebwrgvwai.supabase.co';
const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

type Request = { method?: string; headers: Record<string, string | string[] | undefined> };
type Response = { setHeader(name: string, value: string): void; status(code: number): { end(): void; json(body: unknown): void } };

export default async function handler(req: Request, res: Response) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const env = process.env, auth = req.headers.authorization;
  if (!env.CRON_SECRET || typeof auth !== 'string' || !timingSafeEqual(createHash('sha256').update(auth).digest(), createHash('sha256').update('Bearer ' + env.CRON_SECRET).digest())) return res.status(401).end();
  if (env.WUDAYN_REGISTRATION_SCREENING_ENABLED === 'false') return res.status(200).json({ enabled: false });
  const key = env.OPENAI_API_KEY, serviceKey = env.SUPABASE_SERVICE_ROLE_KEY, model = env.WUDAYN_SCREENING_MODEL || 'gpt-5.4-mini';
  if (env.VERCEL_ENV !== 'production' || !key || !serviceKey || !/^[A-Za-z0-9_.:-]{1,80}$/.test(model)) return res.status(503).end();
  try {
    // One applicant per run keeps the model call inside the function's time limit.
    return res.status(200).json({ enabled: true, ...await screenRegistrations({ endpoint: ENDPOINT, model, key, project: PROJECT, serviceKey }, fetch, 1) });
  } catch { return res.status(503).end(); }
}
