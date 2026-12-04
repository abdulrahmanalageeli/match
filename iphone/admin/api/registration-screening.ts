import { createHash, timingSafeEqual } from 'node:crypto';
import { screenRegistrations } from '../server/registration-screening.ts';
import type { VercelRequest, VercelResponse } from '@vercel/node';

// Scheduled worker for the registration interview rubric. Off unless
// WUDAYN_REGISTRATION_SCREENING_ENABLED is "true" and an approved model is configured.
export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET' && req.method !== 'POST') return res.status(405).end();
  const env = process.env, auth = req.headers.authorization;
  if (!env.CRON_SECRET || typeof auth !== 'string' || !timingSafeEqual(createHash('sha256').update(auth).digest(), createHash('sha256').update('Bearer ' + env.CRON_SECRET).digest())) return res.status(401).end();
  if (env.WUDAYN_REGISTRATION_SCREENING_ENABLED !== 'true') return res.status(200).json({ enabled: false });
  const { WUDAYN_SCREENING_MODEL_ENDPOINT: endpoint, WUDAYN_SCREENING_APPROVED_MODEL: model, WUDAYN_SCREENING_MODEL_KEY: key, NISFAYN_SUPABASE_URL: project, NISFAYN_SERVICE_ROLE_KEY: serviceKey } = env;
  if (env.VERCEL_ENV !== 'production' || !project || project !== 'https://wupkifqbwhhebwrgvwai.supabase.co' || !serviceKey || !endpoint || !model || !key
    || !/^[A-Za-z0-9_.:-]{1,80}$/.test(model)) return res.status(503).end();
  try {
    const url = new URL(endpoint);
    if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search) return res.status(503).end();
    // One applicant per run keeps the model call inside the function's time limit.
    return res.status(200).json({ enabled: true, ...await screenRegistrations({ endpoint, model, key, project, serviceKey }, fetch, 1) });
  } catch { return res.status(503).end(); }
}
