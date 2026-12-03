// Acquisition source and leave reasons. Both are optional and best-effort:
// a failure never blocks signup, pausing or deleting an account.
import { callRpc, cloudSessionId } from './cloud';

const landingKey = 'wudayn.landing.v1';
const heardKey = 'wudayn.heard-about.v1';
const sentKey = 'wudayn.acquisition.sent.v1';
const maxAge = 90 * 86400_000;

export const heardAboutOptions = [
  ['friend_family', 'صديق أو قريب'], ['tiktok', 'تيك توك'], ['instagram', 'إنستغرام'], ['snapchat', 'سناب شات'],
  ['x', 'إكس'], ['youtube', 'يوتيوب'], ['search', 'بحث في الإنترنت'], ['event', 'فعالية'], ['other', 'أخرى'],
] as const;
export type HeardAbout = typeof heardAboutOptions[number][0];

export const leaveReasonOptions = {
  delete: [['married', 'تزوّجت أو تمّت خطبتي'], ['found_outside', 'وجدت شخصًا خارج وُدَين'], ['no_matches', 'لم أجد ملفات مناسبة'], ['price', 'السعر'], ['privacy', 'قلق على الخصوصية'], ['hard_to_use', 'صعوبة الاستخدام'], ['other', 'سبب آخر']],
  pause: [['talking_to_someone', 'أتعرّف على شخص حاليًا'], ['need_time', 'أحتاج وقتًا'], ['busy', 'سفر أو انشغال'], ['no_matches', 'لم أجد ملفات مناسبة'], ['other', 'سبب آخر']],
} as const;

const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Private mode: skip quietly. */ } };
const token = (value: string | null, pattern: RegExp, lower = true) => {
  const clean = (value ?? '').trim();
  const next = lower ? clean.toLowerCase() : clean;
  return pattern.test(next) ? next : undefined;
};

/** First touch wins: keep the earliest campaign link for 90 days. */
export function captureLanding(href = window.location.href, referrer = document.referrer) {
  try {
    const params = new URL(href).searchParams;
    let referrerHost: string | undefined;
    try { const host = referrer ? new URL(referrer).hostname.toLowerCase() : ''; if (host && host !== window.location.hostname) referrerHost = token(host, /^[a-z0-9.-]{3,100}$/); } catch { /* Ignore malformed referrers. */ }
    const value = {
      source: token(params.get('utm_source'), /^[a-z0-9_.-]{1,40}$/),
      medium: token(params.get('utm_medium'), /^[a-z0-9_.-]{1,40}$/),
      campaign: token(params.get('utm_campaign'), /^[A-Za-z0-9_.-]{1,60}$/, false),
      ref: token(params.get('ref'), /^[A-Za-z0-9_-]{3,32}$/, false),
      referrerHost,
    };
    if (!Object.values(value).some(Boolean)) return;
    const previous = read(landingKey);
    if (previous && Date.now() - (JSON.parse(previous).at ?? 0) < maxAge) return;
    write(landingKey, JSON.stringify({ ...value, at: Date.now() }));
  } catch { /* Never let attribution affect the app. */ }
}

export function rememberHeardAbout(value: HeardAbout) { write(heardKey, value); }
export function heardAbout(): HeardAbout | null { return (read(heardKey) as HeardAbout | null) ?? null; }

/** Send once per account; the self-reported answer may follow later, once. */
export async function syncAcquisition(account?: string) {
  try {
    account ??= (await cloudSessionId()) ?? undefined;
    if (!account) return;
    const sent = JSON.parse(read(sentKey) ?? '{}') as Record<string, { landing?: boolean; heard?: boolean }>;
    const state = sent[account] ?? {};
    const landingRaw = read(landingKey), landing = landingRaw ? JSON.parse(landingRaw) : null;
    const freshLanding = landing && Date.now() - (landing.at ?? 0) < maxAge ? landing : null;
    const heard = heardAbout();
    const payload: Record<string, string> = {};
    if (!state.landing && freshLanding) for (const key of ['source', 'medium', 'campaign', 'ref', 'referrerHost']) if (freshLanding[key]) payload[key] = freshLanding[key];
    if (!state.heard && heard) payload.heardAbout = heard;
    if (!Object.keys(payload).length) return;
    const stored = await callRpc<boolean>('wudayn_acquisition', { payload });
    if (!stored) return;
    sent[account] = { landing: state.landing || !!freshLanding, heard: state.heard || !!heard };
    write(sentKey, JSON.stringify(sent));
  } catch { /* Retried on the next sign-in. */ }
}

export async function recordLeaveReason(kind: 'delete' | 'pause', reason: string | null) {
  if (!reason) return;
  try { await callRpc('wudayn_leave_reason', { kind, reason }); } catch { /* Optional by design. */ }
}
