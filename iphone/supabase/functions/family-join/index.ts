import { createClient } from 'npm:@supabase/supabase-js@2.112.3';
import { accessError, guardianNetworkAddress, hashGuardianValue } from '../_shared/guardian-access.ts';
import { parseFamilyJoin, performFamilyJoin } from '../_shared/family-join.ts';

const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type,apikey', 'Access-Control-Allow-Methods': 'POST,OPTIONS', 'Referrer-Policy': 'no-referrer' };
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method !== 'POST') return Response.json({ error: 'Method not allowed' }, { status: 405, headers });
  try {
    const url = Deno.env.get('SUPABASE_URL') ?? '';
    if (new URL(url).hostname !== 'wupkifqbwhhebwrgvwai.supabase.co') throw accessError('الخدمة غير متاحة في هذه البيئة.', 503);
    if (!request.headers.get('content-type')?.startsWith('application/json')) throw accessError('الطلب غير صالح.', 415);
    const text = await request.text();
    if (text.length > 2048) throw accessError('الطلب أكبر من الحد المسموح.', 413);
    const input = parseFamilyJoin(JSON.parse(text));
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const networkHash = await hashGuardianValue(key + ':family:' + guardianNetworkAddress(request.headers));
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    const result = await performFamilyJoin(input, networkHash, {
      rpc: (name, args) => client.rpc(name, args),
      createUser: attributes => client.auth.admin.createUser(attributes),
      deleteUser: async id => { const { error } = await client.auth.admin.deleteUser(id); if (error && error.status !== 404) throw error; },
      signIn: async (email, password) => {
        const auth = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } });
        const { data, error } = await auth.auth.signInWithPassword({ email, password });
        if (error || !data.session) throw accessError('انضممت، لكن تعذّر فتح الغرفة. اطلب رابطًا جديدًا ممن دعاك.', 503);
        return data.session;
      },
    });
    return Response.json(result, { headers });
  } catch (cause) {
    const error = cause as { status?: number; message?: string };
    return Response.json({ error: error.message && /[؀-ۿ]/.test(error.message) ? error.message : 'تعذّر إتمام الطلب. حاول مجددًا.' }, { status: error.status ?? 500, headers });
  }
});
