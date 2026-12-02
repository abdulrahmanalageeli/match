import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MembershipAccess } from '../../src/membership/access';
import { Community } from '../../src/community/Community';
import { demoCommunity, demoProfile, type PublicPerson } from '../../src/community/data';
import { ViewerSearch } from '../../src/community/chatBridge';
import { demoLunaScore } from '../../src/community/demoLunaSearch';
import { lunaResultCard } from '../../src/community/lunaResultCard.mjs';
import type { LunaResults } from '../../src/community/lunaSearchClient';
import { initializeDevicePreferences } from '../../src/settings/preferences';
import { setMemberIdentity } from '../../src/ui/memberIdentity';
import '../../src/design.css'; import '../../src/flows.css'; import '../../src/screens.css'; import '../../src/motion.css';
import '../../src/community/arrivalDiscovery.css'; import '../../src/community/arrivalChat.css'; import '../../src/arrivalSurfaces.css';
import '../../src/typography.css'; import '../../src/accessibility.css'; import '../../src/compatibility/fitSheet.css';

// The real Explore screen with fictional people. Luna's planner is replaced by a small local reader of
// a few known phrases, so plan editing, loosening, recent searches and result cards can be exercised
// without any hosted request.
const params = new URLSearchParams(location.search);
const viewer = { scope: 'fixture', gender: 'man' as const, city: 'الرياض', interests: ['القراءة', 'السفر'] };
const source = demoCommunity(() => ({ ...demoProfile, gender: 'man' }));
setMemberIdentity({ name: 'عبدالله' });
declare global { interface Window { lunaCalls: { query: string; previous?: string }[]; lunaPages: number } }
window.lunaCalls = []; window.lunaPages = 0;

type Options = LunaResults['options'];
function plan(text: string): Pick<Options, 'luna' | 'lunaFields'> {
  const lunaFields: Record<string, unknown> = {}, luna: unknown[] = [];
  const soft = /يا ليت|أفضّ?ل|لو أمكن/u.test(text);
  for (const city of ['الرياض', 'جدة', 'الدمام', 'مكة']) if (text.includes(city)) lunaFields.city = city;
  if (/مدينتي/u.test(text)) lunaFields.city = viewer.city;
  const upTo = text.match(/أقل من (\d+)/u); if (upTo) lunaFields.maxAge = Number(upTo[1]) - 1;
  if (/ما يدخن|لا يدخن|ما تدخن/u.test(text)) lunaFields.smoking = 'never';
  for (const interest of ['القراءة', 'السفر', 'التصوير', 'الطبخ', 'المشي']) if (text.includes(interest))
    luna.push({ field: 'interest', kind: soft ? 'prefer' : 'must', label: interest, terms: [interest] });
  if (/اهتماماتي/u.test(text)) luna.push({ field: 'interest', kind: 'prefer', label: 'يشاركك اهتماماتك', terms: viewer.interests });
  if (/الفلك/u.test(text)) luna.push({ field: 'profileText', kind: 'must', label: 'ذكر الفلك', terms: ['الفلك', 'النجوم'] });
  if (/توافق/u.test(text)) luna.push({ field: 'compatibility', kind: 'prefer', label: 'توافق عالٍ', terms: ['80..100'] });
  return { luna, lunaFields };
}
async function page(options: Options): Promise<LunaResults> {
  window.lunaPages++;
  if (params.has('slow')) await new Promise(done => setTimeout(done, 700));
  const everyone = await source.discover({ mode: 'all' }) as PublicPerson[];
  const scored = everyone.map(person => ({ person, score: demoLunaScore(person, options) })).filter(item => item.score >= 0)
    .sort((a, b) => b.score - a.score || (b.person.fit?.percentage ?? 0) - (a.person.fit?.percentage ?? 0));
  const offset = options.offset ?? 0, size = 6;
  return { options: { ...options, offset }, nextOffset: scored.length > offset + size ? offset + size : null,
    people: scored.slice(offset, offset + size).map(({ person, score }) => lunaResultCard({ ...person, lunaPreferenceScore: score }, options)) };
}
source.lunaPage = page;
source.lunaSearch = async (query, filters, previous) => {
  window.lunaCalls.push({ query, previous });
  if (/سرّي|الراتب/u.test(query)) return { options: { ...filters, luna: [], lunaFields: {}, offset: 0 }, people: [], unsupported: ['الراتب'] };
  const merged = plan([previous, query].filter(Boolean).join(' '));
  if (previous && /جدة/u.test(query)) merged.lunaFields.city = 'جدة';
  return page({ mode: 'all', ...filters, eligibleOnly: true, ...merged, offset: 0 });
};
const noop = () => {};
function Preview() {
  const [tab, setTab] = useState<'discover' | 'curated' | 'inbox' | 'chats'>('discover');
  return <div className="phone-app"><Community source={source} tab={tab} onTab={setTab} viewerGender="man"
    onMutual={noop} onConversationOpened={noop} onHome={() => setTab('curated')} onAccount={noop} paused={false} onResume={noop}/></div>;
}
initializeDevicePreferences();
const tier = params.get('tier') === 'premium' ? 'premium' : 'seriousness';
createRoot(document.getElementById('root')!).render(<MembershipAccess.Provider value={{ premium: true, tier, upgrade: noop }}>
  <ViewerSearch.Provider value={params.has('noViewer') ? undefined : viewer}><Preview/></ViewerSearch.Provider></MembershipAccess.Provider>);
