export const familyConsentVersion = 'family-v1' as const;
export type FamilyRelationship = 'father' | 'mother' | 'brother' | 'sister' | 'relative';
export type FamilyAction = 'match_state' | 'invite' | 'remove_relative' | 'revoke_invite' | 'consent' | 'state' | 'messages' | 'send' | 'read' | 'leave_room' | 'close_room' | 'export' | 'delete_family';
export type FamilyParticipant = { id: string; name: string; role: 'member' | 'family'; accepted?: boolean; left?: boolean };
export type FamilyRoom = {
  id: string; title: string; status: 'pending' | 'active' | 'closed'; participants: FamilyParticipant[];
  needsApproval: boolean; needsAcceptance: boolean; canRead: boolean; canSend: boolean; unread: number; leftByMe?: boolean;
  connectionId: string; createdAt: string;
};
export type FamilyMessage = { id: string; body: string; senderName: string; senderId: string; senderIsMe: boolean; createdAt: string; clientId: string };

/** One relative seated in the room. */
export type FamilySeat = { id: string; name: string; relationship: FamilyRelationship; joinedAt?: string };
export type FamilyPendingInvite = { id: string; relationship: FamilyRelationship; expiresAt: string };
export type FamilyRoomSummary = { id: string; status: 'waiting' | 'active' | 'closed'; canRead: boolean; unread: number; participants: FamilyParticipant[] };
/** A member's view of one introduction. */
export type FamilyMatchState = {
  role: 'member'; connectionId: string; available: boolean; participantId?: string; peerName?: string;
  mine?: boolean; peerInvited?: boolean; room?: FamilyRoomSummary | null;
  myFamily?: FamilySeat[]; peerFamily?: FamilySeat[]; invites?: FamilyPendingInvite[];
};
/** A relative's view: the rooms they were invited into. */
export type FamilyGuestRoom = FamilyRoomSummary & { connectionId: string; inviterName: string; relationship: FamilyRelationship | null; left: boolean };
export type FamilyGuestState = { role: 'guardian'; participantId: string; displayName: string | null; rooms: FamilyGuestRoom[] };
export type FamilyInvite = { token: string; expiresAt: string; inviteId: string; state: FamilyMatchState };
export type FamilyInvitePreview = { inviterName: string; relationship: FamilyRelationship; expiresAt: string };
export type FamilyResult = FamilyMatchState | FamilyGuestState | FamilyInvite | FamilyMessage[] | string | { deleted: true } | Record<string, unknown>;
export type FamilyRequest = (action: FamilyAction, payload?: Record<string, unknown>) => Promise<FamilyResult>;

export const relationshipLabels: Record<FamilyRelationship, string> = { father: 'الأب', mother: 'الأم', brother: 'الأخ', sister: 'الأخت', relative: 'من الأقارب' };
/** How the member names who they are inviting. */
export const inviteChoices: { id: FamilyRelationship; label: string }[] = [
  { id: 'father', label: 'أبي' }, { id: 'mother', label: 'أمي' }, { id: 'brother', label: 'أخي' }, { id: 'sister', label: 'أختي' }, { id: 'relative', label: 'قريب آخر' },
];
export const familySeatsPerSide = 3;

export function validFamilyToken(value: string): boolean { return /^[a-f0-9]{64}$/i.test(value); }
export function unwrapFamilyResult(value: unknown): FamilyResult {
  if (value && typeof value === 'object' && 'error' in value && typeof value.error === 'string') throw Error(value.error);
  return value as FamilyResult;
}
export function isFamilyMatchState(value: unknown): value is FamilyMatchState {
  return Boolean(value && typeof value === 'object' && (value as FamilyMatchState).role === 'member' && typeof (value as FamilyMatchState).connectionId === 'string');
}
export function isFamilyGuestState(value: unknown): value is FamilyGuestState {
  return Boolean(value && typeof value === 'object' && (value as FamilyGuestState).role === 'guardian' && Array.isArray((value as FamilyGuestState).rooms));
}

/** The public web origin that serves the relative's page. Native builds have no web origin of their own. */
export const familyPublicOrigin = 'https://nisfayn-preview.vercel.app';
/** The invitation secret travels only in the URL fragment, never to a server log. */
export function familyInviteUrl(token: string, origin: string = familyPublicOrigin): string {
  if (!validFamilyToken(token)) throw Error('رمز الدعوة غير صالح.');
  let base: URL;
  try { base = new URL(origin); } catch { base = new URL(familyPublicOrigin); }
  const local = base.protocol !== 'https:' || base.username || base.password || !base.hostname.includes('.') ||
    /^(localhost|127\.|0\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i.test(base.hostname) || /\.(localhost|local)$/i.test(base.hostname);
  const url = new URL('/?family=1', local ? familyPublicOrigin : base.origin);
  url.hash = `invite=${token.toLowerCase()}`;
  return url.href;
}
export function familyShareText(peerName?: string): string {
  return `السلام عليكم، أدعوك إلى «غرفة الأهل» في وُدَين لنتعارف مع أهل ${peerName || 'من أتعرّف عليه'}. افتح الرابط واكتب اسمك فقط؛ لا تحتاج إلى حساب.`;
}

/** Room shape the shared chat expects, built from a member or relative summary. */
export function familyChatRoom(room: FamilyRoomSummary, connectionId: string): FamilyRoom {
  return { id: room.id, title: 'غرفة الأهل', status: room.status === 'active' ? 'active' : room.status === 'closed' ? 'closed' : 'pending', participants: room.participants,
    needsApproval: false, needsAcceptance: false, canRead: room.canRead, canSend: room.canRead, unread: room.unread, connectionId, createdAt: '' };
}

export function boundedFamilyPayload(action: FamilyAction, payload: Record<string, unknown> = {}): Record<string, unknown> {
  if (action === 'invite') {
    if (!Object.hasOwn(relationshipLabels, String(payload.relationship))) throw Error('اختر من تدعو.');
    return { connectionId: payload.connectionId, relationship: payload.relationship, ...(typeof payload.replaceInviteId === 'string' ? { replaceInviteId: payload.replaceInviteId } : {}) };
  }
  if (action === 'send') {
    const body = typeof payload.body === 'string' ? payload.body.trim() : '';
    if (!body || body.length > 1000) throw Error('اكتب رسالة لا تتجاوز ١٠٠٠ حرف.');
    return { roomId: payload.roomId, body, clientId: payload.clientId };
  }
  return payload;
}

/** Explicit local demo: invitations are created but no real relative can join. */
export function createDemoFamily(
  connection: (id: string) => { name: string; id: string } | null,
  _viewer: () => string, notify: () => void,
): FamilyRequest {
  const invites = new Map<string, FamilyPendingInvite[]>();
  const state = (id: string): FamilyMatchState => {
    const peer = connection(id);
    if (!peer) { invites.delete(id); return { role: 'member', connectionId: id, available: false }; }
    const mine = invites.get(id) ?? [];
    return { role: 'member', connectionId: id, available: true, participantId: 'demo-viewer', peerName: peer.name, mine: mine.length > 0, peerInvited: false,
      room: mine.length ? { id: 'demo-room-' + id, status: 'waiting', canRead: false, unread: 0, participants: [] } : null, myFamily: [], peerFamily: [], invites: mine };
  };
  return async (action, payload = {}) => {
    const id = typeof payload.connectionId === 'string' ? payload.connectionId : '';
    if (action === 'match_state') return state(id);
    if (action === 'invite') {
      if (!connection(id)) throw Error('إشراك الأهل متاح مع تعارف مقبول فقط.');
      const list = (invites.get(id) ?? []).filter(item => item.id !== payload.replaceInviteId);
      if (list.length >= familySeatsPerSide) throw Error('يمكنك دعوة ثلاثة من أهلك.');
      const invite = { id: crypto.randomUUID(), relationship: payload.relationship as FamilyRelationship, expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() };
      invites.set(id, [...list, invite]); notify();
      const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('');
      return { token, expiresAt: invite.expiresAt, inviteId: invite.id, state: state(id) };
    }
    if (action === 'revoke_invite') { for (const [key, list] of invites) invites.set(key, list.filter(item => item.id !== payload.inviteId)); notify(); return state(id); }
    if (action === 'consent' && payload.agree === false) { invites.delete(id); notify(); return state(id); }
    if (action === 'messages') return [];
    throw Error('هذه معاينة محلية. انضمام الأهل والمحادثة متاحان في الحساب المتصل.');
  };
}
