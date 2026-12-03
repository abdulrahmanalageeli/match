import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFamilyJoin, performFamilyJoin } from '../supabase/functions/_shared/family-join.ts';

const raw = { token: 'A'.repeat(64), displayName: '  أبو   فهد ', adult: true, consentVersion: 'family-v1' };
function fixture(options = {}) {
  const calls = [];
  return { calls, service: {
    rpc: async (name, args) => {
      calls.push([name, args]);
      if (name === 'family_access_limit') return { data: { allowed: options.allowed !== false }, error: options.limiterError ? {} : null };
      if (name === 'family_join') return options.joinError ? { data: null, error: options.joinError } : { data: { roomId: 'room' }, error: null };
      return { data: null, error: {} };
    },
    createUser: async value => { calls.push(['createUser', value]); return { data: { user: { id: 'relative-id' } }, error: null }; },
    deleteUser: async id => { calls.push(['deleteUser', id]); },
    signIn: async (email, password) => { calls.push(['signIn', email, password]); return { access_token: 'access', refresh_token: 'refresh', expires_at: 1, user: { id: 'relative-id' } }; },
  } };
}

test('joining needs a full invitation token, a real name and the adult attestation; injected fields are ignored', () => {
  for (const override of [{ token: 'short' }, { token: 'g'.repeat(64) }, { displayName: 'ا' }, { displayName: 'ا'.repeat(61) }, { adult: false }, { consentVersion: 'old' }]) assert.throws(() => parseFamilyJoin({ ...raw, ...override }));
  const parsed = parseFamilyJoin({ ...raw, guardian_account: false, userId: 'victim' });
  assert.deepEqual(parsed, { token: 'a'.repeat(64), displayName: 'أبو فهد' });
});

test('the service binds a fresh private sign-in to the invitation and returns only a session', async () => {
  const f = fixture(); const result = await performFamilyJoin(parseFamilyJoin(raw), 'network-hash', f.service);
  assert.deepEqual(result, { ok: true, session: { access_token: 'access', refresh_token: 'refresh', expires_at: 1 } });
  const created = f.calls.find(([name]) => name === 'createUser')[1];
  assert.deepEqual(created.app_metadata, { guardian_account: true }); assert.equal(created.email_confirm, true);
  assert.match(created.email, /^[0-9a-f]{32}@guardian\.nisfayn\.invalid$/); assert.match(created.password, /^[0-9a-f]{64}$/);
  assert.deepEqual(f.calls.find(([name]) => name === 'family_join')[1], { account_id: 'relative-id', invite_token: 'a'.repeat(64), display_name: 'أبو فهد' });
  assert.equal(JSON.stringify(result).includes(created.password), false);
  assert.equal(f.calls.find(([name]) => name === 'family_access_limit')[1].username_hash.includes('a'.repeat(64)), false, 'the token is hashed for rate limiting');
});

test('limits fail closed before any sign-in exists, and a rejected invitation removes the new sign-in', async () => {
  for (const options of [{ allowed: false }, { limiterError: true }]) { const f = fixture(options); await assert.rejects(performFamilyJoin(parseFamilyJoin(raw), 'n', f.service)); assert.equal(f.calls.length, 1); }
  const expired = fixture({ joinError: { message: 'انتهت صلاحية الدعوة أو استُخدمت. اطلب رابطًا جديدًا ممن دعاك.', code: 'P0002' } });
  await assert.rejects(performFamilyJoin(parseFamilyJoin(raw), 'n', expired.service), error => error.status === 410 && /انتهت/.test(error.message));
  assert.deepEqual(expired.calls.at(-1), ['deleteUser', 'relative-id']); assert(!expired.calls.some(([name]) => name === 'signIn'));
  const opaque = fixture({ joinError: { message: 'Family account unavailable' } });
  await assert.rejects(performFamilyJoin(parseFamilyJoin(raw), 'n', opaque.service), /تعذّر الانضمام/);
});
