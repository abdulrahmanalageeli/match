import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FamilyBridgePanel } from '../../src/family/FamilyBridge';
import { GuardianPortal } from '../../src/family/GuardianPortal';
import { demoCommunity, demoProfile } from '../../src/community/data';
import type { FamilyMatchState, FamilyMessage, FamilyPendingInvite, FamilyRelationship, FamilyRequest, FamilySeat } from '../../src/family/model';
import '../../src/design.css'; import '../../src/flows.css'; import '../../src/screens.css'; import '../../src/motion.css';
import '../../src/community/community.css'; import '../../src/arrivalSurfaces.css'; import '../../src/typography.css'; import '../../src/accessibility.css';

// Synthetic, in-memory family room for visual and interaction checks. No account or backend.
type World = { mine: boolean; peerInvited: boolean; myFamily: FamilySeat[]; peerFamily: FamilySeat[]; invites: FamilyPendingInvite[]; messages: FamilyMessage[];
  relative: { session: string | null; used: boolean; name: string; left: boolean } };
const params = new URLSearchParams(location.search), preset = params.get('preset') ?? 'empty';
const token = 'ab'.repeat(32), expiresAt = new Date(Date.now() + 6 * 86_400_000).toISOString();
const seat = (id: string, name: string, relationship: FamilyRelationship): FamilySeat => ({ id: 'family:' + id, name, relationship, joinedAt: new Date().toISOString() });
const world: World = { mine: false, peerInvited: false, myFamily: [], peerFamily: [], invites: [], messages: [], relative: { session: null, used: false, name: '', left: false } };
if (preset === 'waiting') { world.mine = true; world.invites = [{ id: 'i1', relationship: 'father', expiresAt }]; }
if (preset === 'peer') { world.peerInvited = true; world.peerFamily = [seat('p1', 'أم سارة', 'mother')]; }
if (preset === 'open' || preset === 'full') {
  Object.assign(world, { mine: true, peerInvited: true, myFamily: [seat('m1', 'أبو فهد', 'father')], peerFamily: [seat('p1', 'أم سارة', 'mother')] });
  world.messages = [
    { id: 'm1', clientId: 'c1', body: 'السلام عليكم ورحمة الله، حياكم الله.', senderId: 'family:p1', senderName: 'أم سارة', senderIsMe: false, createdAt: new Date(Date.now() - 3_600_000).toISOString() },
    { id: 'm2', clientId: 'c2', body: 'وعليكم السلام، الله يحييكم. يسعدنا التعارف.', senderId: 'family:m1', senderName: 'أبو فهد', senderIsMe: false, createdAt: new Date(Date.now() - 3_000_000).toISOString() },
  ];
}
if (preset === 'full') { world.myFamily.push(seat('m2', 'عبدالله بن فهد الدوسري', 'brother')); world.invites = [{ id: 'i2', relationship: 'mother', expiresAt }]; world.peerFamily.push(seat('p2', 'أبو سارة', 'father')); }
if (params.get('as') === 'relative' && preset !== 'invite' && preset !== 'used') { world.relative = { session: 'relative', used: true, name: 'أبو فهد', left: false }; Object.assign(world, { mine: true }); if (!world.myFamily.length) world.myFamily = [seat('relative', 'أبو فهد', 'father')]; }
if (preset === 'used') world.relative.used = true;
(window as unknown as { __familyWorld: unknown }).__familyWorld = { world, token };

const active = () => world.mine && world.peerInvited;
function state(): FamilyMatchState {
  return { role: 'member', connectionId: 'qa-match', available: true, participantId: 'member:me', peerName: 'سارة', mine: world.mine, peerInvited: world.peerInvited,
    room: world.mine || world.peerInvited ? { id: 'qa-room', status: active() ? 'active' : 'waiting', canRead: active(), unread: active() ? world.messages.filter(item => item.senderId !== 'member:me').length : 0,
      participants: [{ id: 'member:me', name: 'فهد', role: 'member' }, { id: 'member:peer', name: 'سارة', role: 'member' }, ...[...world.myFamily, ...world.peerFamily].map(item => ({ id: item.id, name: item.name, role: 'family' as const }))] } : null,
    myFamily: world.myFamily, peerFamily: world.peerFamily, invites: world.invites };
}
export function messagesFor(me: string): FamilyMessage[] { return world.messages.map(item => ({ ...item, senderIsMe: item.senderId === me })); }
const member: FamilyRequest = async (action, payload = {}) => {
  if (action === 'match_state') return state();
  if (action === 'invite') {
    world.invites = world.invites.filter(item => item.id !== payload.replaceInviteId);
    if (world.myFamily.length + world.invites.length >= 3) throw Error('يمكنك دعوة ثلاثة من أهلك. أزل أحدهم أو ألغِ دعوة لم تُستخدم.');
    world.invites.push({ id: crypto.randomUUID(), relationship: payload.relationship as FamilyRelationship, expiresAt }); world.mine = true;
    return { token, expiresAt, inviteId: world.invites.at(-1)!.id, state: state() };
  }
  if (action === 'revoke_invite') { world.invites = world.invites.filter(item => item.id !== payload.inviteId); return state(); }
  if (action === 'remove_relative') { world.myFamily = world.myFamily.filter(item => item.id !== payload.participantId); return state(); }
  if (action === 'consent' && payload.agree === false) { Object.assign(world, { mine: false, peerInvited: false, myFamily: [], peerFamily: [], invites: [] }); return state(); }
  if (action === 'messages') return messagesFor('member:me');
  if (action === 'send') { world.messages.push({ id: crypto.randomUUID(), clientId: String(payload.clientId), body: String(payload.body), senderId: 'member:me', senderName: 'فهد', senderIsMe: true, createdAt: new Date().toISOString() }); return 'ok'; }
  if (action === 'read') return 'ok';
  throw Error('غير متاح في الاختبار المحلي.');
};

function Fixture() {
  const [, setTick] = useState(0), [exited, setExited] = useState(false);
  const source = useMemo(() => ({ ...demoCommunity(() => demoProfile), family: member, familyTestMode: true }), []);
  const bump = () => setTick(value => value + 1);
  const controls = <nav className="qa-controls" aria-label="أدوات الاختبار المحلي" style={{ display: 'flex', gap: 6, justifyContent: 'center', padding: 4, fontSize: 11, background: '#f4ecee' }}>
    <button onClick={() => { const next = world.invites.shift(); if (next) { world.myFamily.push(seat(crypto.randomUUID(), next.relationship === 'mother' ? 'أم فهد' : 'أبو فهد', next.relationship)); bump(); } }}>انضمام قريب مدعو</button>
    <button onClick={() => { world.peerInvited = true; world.peerFamily.push(seat(crypto.randomUUID(), 'أم سارة', 'mother')); bump(); }}>دعوة من الطرف الآخر</button>
  </nav>;
  if (exited) return <p role="status">تمت العودة من جسر الأهل</p>;
  if (params.get('as') === 'relative') return <GuardianPortal inviteToken={preset === 'invite' || preset === 'used' ? token : undefined} onExit={() => {}}/>;
  return <>{params.has('controls') && controls}<FamilyBridgePanel source={source} onBack={() => setExited(true)} connectionId="qa-match" name="سارة"/></>;
}
createRoot(document.getElementById('root')!).render(<Fixture/>);
