// A relative opens the invitation link, types a name, and is in. The service
// creates a private sign-in for them (internal alias, random password that is
// never shown), binds it to the invitation in one database call, and returns
// a session. Losing the session means asking the member for a new link.
import { accessError, hashGuardianValue } from './guardian-access.ts';

type ServiceError = { message?: string; status?: number; code?: string };
type Result = { data: unknown; error: ServiceError | null };
export type FamilyJoinServices = {
  rpc: (name: string, args: Record<string, unknown>) => PromiseLike<Result>;
  createUser: (attributes: { email: string; password: string; email_confirm: true; app_metadata: { guardian_account: true } }) => Promise<{ data: { user: { id: string } | null }; error: ServiceError | null }>;
  deleteUser: (id: string) => Promise<unknown>;
  signIn: (email: string, password: string) => Promise<{ access_token: string; refresh_token: string; expires_at?: number }>;
};
export type FamilyJoinInput = { token: string; displayName: string };

export function parseFamilyJoin(value: unknown): FamilyJoinInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw accessError('الطلب غير صالح.');
  const input = value as Record<string, unknown>;
  const token = typeof input.token === 'string' ? input.token.trim().toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(token)) throw accessError('رابط الدعوة غير صالح. اطلب رابطًا جديدًا ممن دعاك.');
  const displayName = typeof input.displayName === 'string' ? input.displayName.trim().replace(/\s+/g, ' ') : '';
  if (displayName.length < 2 || displayName.length > 60) throw accessError('اكتب اسمك من حرفين إلى ٦٠ حرفًا.');
  if (input.adult !== true || input.consentVersion !== 'family-v1') throw accessError('أكّد أن عمرك ١٨ عامًا أو أكثر وموافقتك على الشروط.');
  return { token, displayName };
}

function secret(bytes: number): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function performFamilyJoin(input: FamilyJoinInput, networkHash: string, service: FamilyJoinServices) {
  // The invitation itself is the rate scope: one link cannot be hammered, and the network and global caps still apply.
  const limit = await service.rpc('family_access_limit', { operation: 'register', username_hash: await hashGuardianValue('join:' + input.token), network_hash: networkHash });
  if (limit.error || !limit.data || typeof limit.data !== 'object' || !('allowed' in limit.data)) throw accessError('الخدمة غير متاحة مؤقتًا. حاول لاحقًا.', 503);
  if (limit.data.allowed !== true) throw accessError('طلبات كثيرة. انتظر قليلًا ثم حاول مجددًا.', 429);
  const email = secret(16) + '@guardian.nisfayn.invalid', password = secret(32);
  const created = await service.createUser({ email, password, email_confirm: true, app_metadata: { guardian_account: true } });
  if (created.error || !created.data.user) throw accessError('تعذّر الانضمام الآن. حاول مجددًا بعد قليل.', created.error?.status === 429 ? 429 : 503);
  const id = created.data.user.id;
  try {
    const joined = await service.rpc('family_join', { account_id: id, invite_token: input.token, display_name: input.displayName });
    if (joined.error || !joined.data) {
      const message = joined.error?.message ?? '';
      throw accessError(/[؀-ۿ]/.test(message) ? message : 'تعذّر الانضمام الآن. حاول مجددًا بعد قليل.', joined.error?.code === 'P0002' ? 410 : 400);
    }
  } catch (error) {
    // Never leave an unbound sign-in behind.
    for (let attempt = 0; attempt < 2; attempt++) { try { await service.deleteUser(id); break; } catch { /* retry once */ } }
    throw error;
  }
  const session = await service.signIn(email, password);
  return { ok: true as const, session: { access_token: session.access_token, refresh_token: session.refresh_token, expires_at: session.expires_at } };
}
