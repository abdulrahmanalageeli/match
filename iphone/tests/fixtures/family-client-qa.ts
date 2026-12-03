// Stands in for src/family/client.ts in the synthetic family fixture. No network.
import type { FamilyInvitePreview, FamilyRequest } from '../../src/family/model';

type Shared = { world: { relative: { session: string | null; used: boolean; name: string; left: boolean }; mine: boolean; peerInvited: boolean; myFamily: { id: string; name: string; relationship: string }[]; messages: { id: string; clientId: string; body: string; senderId: string; senderName: string; createdAt: string }[] }; token: string };
const shared = () => (window as unknown as { __familyWorld: Shared }).__familyWorld;
const fakeAuth = { auth: { getSession: async () => ({ data: { session: shared().world.relative.session ? { user: { id: shared().world.relative.session } } : null }, error: null }) }, rpc: () => ({ abortSignal: async () => ({ data: [], error: null }) }) };
export function guardianClient() { return fakeAuth as never; }
export function guardianError(error: unknown): string { return error instanceof Error ? error.message : 'تعذّر إتمام الطلب.'; }
export async function familyInvitePreview(token: string): Promise<FamilyInvitePreview | null> {
  const { world, token: valid } = shared();
  return token === valid && !world.relative.used ? { inviterName: 'فهد', relationship: 'father', expiresAt: new Date(Date.now() + 6 * 86_400_000).toISOString() } : null;
}
export async function joinFamily(_token: string, name: string): Promise<string> {
  const { world } = shared(); await new Promise(resolve => setTimeout(resolve, 300));
  world.relative = { session: 'relative', used: true, name: name.trim(), left: false }; world.mine = true;
  world.myFamily.push({ id: 'family:relative', name: name.trim(), relationship: 'father' });
  return 'relative';
}
export function guardianFamilyRequest(): FamilyRequest {
  return async (action, payload = {}) => {
    const { world } = shared(), open = world.mine && world.peerInvited && !world.relative.left;
    if (action === 'match_state') return { role: 'guardian', participantId: 'family:relative', displayName: world.relative.name, rooms: [{ id: 'qa-room', connectionId: 'qa-match', status: world.relative.left ? 'closed' : open ? 'active' : 'waiting', canRead: open, unread: open ? world.messages.length : 0, inviterName: 'فهد', relationship: 'father', left: world.relative.left,
      participants: open ? [{ id: 'member:me', name: 'فهد', role: 'member' }, { id: 'member:peer', name: 'سارة', role: 'member' }, { id: 'family:relative', name: world.relative.name, role: 'family' }] : [] }] };
    if (action === 'messages') return world.messages.map(item => ({ ...item, senderIsMe: item.senderId === 'family:relative' }));
    if (action === 'send') { world.messages.push({ id: crypto.randomUUID(), clientId: String(payload.clientId), body: String(payload.body), senderId: 'family:relative', senderName: world.relative.name, createdAt: new Date().toISOString() }); return 'ok'; }
    if (action === 'read') return 'ok';
    if (action === 'leave_room' || action === 'delete_family') { world.relative.left = true; return 'ok'; }
    throw Error('غير متاح في الاختبار المحلي.');
  };
}
export async function guardianLogout() { shared().world.relative.session = null; }
