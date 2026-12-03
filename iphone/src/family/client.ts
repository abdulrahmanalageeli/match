import { createClient, type AuthError, type SupabaseClient } from '@supabase/supabase-js';
import { authStorage } from '../session';
import { resolveDeployment } from '../deployment';
import { boundedFamilyPayload, familyConsentVersion, unwrapFamilyResult, validFamilyToken, type FamilyInvitePreview, type FamilyRequest } from './model';

function deploymentConfig() { return resolveDeployment({ mode: import.meta.env.VITE_MARRIAGE_ENV, url: import.meta.env.VITE_MARRIAGE_SUPABASE_URL, key: import.meta.env.VITE_MARRIAGE_SUPABASE_PUBLISHABLE_KEY }); }

/** The relative's own session, stored apart from any member session on the same browser. */
let client: SupabaseClient | undefined;
export function guardianClient(): SupabaseClient {
  if (client) return client;
  const deployment = deploymentConfig();
  if (!deployment.ready) throw Error('غرفة الأهل غير متاحة في هذه البيئة.');
  client = createClient(deployment.url, deployment.key, { auth: {
    storage: authStorage, storageKey: 'nisfayn-family-sb-' + new URL(deployment.url).host,
    persistSession: true, autoRefreshToken: true, detectSessionInUrl: false,
  } });
  return client;
}
export function guardianError(error: unknown): string {
  const value = error as Partial<AuthError> | null;
  if (value?.status === 429) return 'طلبات كثيرة. انتظر قليلًا ثم حاول مجددًا.';
  if (value?.message && /[؀-ۿ]/.test(value.message)) return value.message;
  return 'تعذّر إتمام الطلب. تحقق من الاتصال وحاول مجددًا.';
}
export function guardianFamilyRequest(expectedUser: string): FamilyRequest {
  return async (action, payload = {}) => {
    const auth = guardianClient();
    const { data, error } = await auth.auth.getSession();
    if (error || data.session?.user.id !== expectedUser) throw Error('انتهت جلستك في غرفة الأهل. اطلب رابطًا جديدًا ممن دعاك.');
    const reply = await auth.rpc('marriage_family', { action, payload: boundedFamilyPayload(action, payload) }).abortSignal(AbortSignal.timeout(15_000));
    if (reply.error) throw Error(guardianError(reply.error));
    return unwrapFamilyResult(reply.data);
  };
}
/** Who sent the link, before the relative joins. Null when the link is used, expired or wrong. */
export async function familyInvitePreview(token: string): Promise<FamilyInvitePreview | null> {
  if (!validFamilyToken(token)) return null;
  const reply = await guardianClient().rpc('marriage_family_invite', { invite_token: token.toLowerCase() }).abortSignal(AbortSignal.timeout(15_000));
  if (reply.error) throw Error(guardianError(reply.error));
  return (reply.data as FamilyInvitePreview | null) ?? null;
}
/** Join with only a name. Returns the new relative's user id. */
export async function joinFamily(token: string, displayName: string): Promise<string> {
  const deployment = deploymentConfig();
  if (!deployment.ready) throw Error('غرفة الأهل غير متاحة في هذه البيئة.');
  const response = await fetch(deployment.url + '/functions/v1/family-join', { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: deployment.key },
    body: JSON.stringify({ token: token.toLowerCase(), displayName: displayName.trim(), adult: true, consentVersion: familyConsentVersion }),
    signal: AbortSignal.timeout(30_000), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  const result = await response.json().catch(() => null) as { ok?: boolean; session?: { access_token: string; refresh_token: string }; error?: string } | null;
  if (!response.ok || !result?.ok || !result.session) throw Error(result?.error || 'تعذّر الانضمام. تحقق من الاتصال وحاول مجددًا.');
  const { data, error } = await guardianClient().auth.setSession(result.session);
  if (error || !data.session) throw Error('انضممت، لكن تعذّر فتح الغرفة على هذا الجهاز. افتح الرابط مرة أخرى.');
  return data.session.user.id;
}
export async function guardianLogout() {
  const { error } = await guardianClient().auth.signOut({ scope: 'local' });
  if (error && ![401,403,404].includes(error.status ?? 0)) throw Error(guardianError(error));
}
