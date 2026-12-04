import {MembershipAccess} from '../../src/membership/access';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Community } from '../../src/community/Community';
import { AssessmentUpdate } from '../../src/community/chatBridge';
// ?olderAssessment shows the screens of a member saved on an older questionnaire.
const olderAssessment = new URLSearchParams(location.search).has('olderAssessment') ? () => {} : undefined;
import { demoCommunity, demoPeople, demoProfile } from '../../src/community/data';
import type { Profile } from '../../src/types';
import { initializeDevicePreferences } from '../../src/settings/preferences';
import { Settings } from '../../src/settings/Settings';
import { MemberTabs } from '../../src/Home';
import { setMemberIdentity } from '../../src/ui/memberIdentity';
import '../../src/design.css';
import '../../src/flows.css';
import '../../src/screens.css';
import '../../src/motion.css';
import '../../src/community/arrivalDiscovery.css';
import '../../src/community/arrivalChat.css';
import '../../src/arrivalSurfaces.css';
import '../../src/typography.css';
import '../../src/accessibility.css';
import '../../src/compatibility/fitSheet.css';

// The real Explore components with fictional local data; no login or hosted writes.
const roster = new URLSearchParams(location.search).get('roster');
const candidate = roster === 'women' || roster === 'men'
  ? demoPeople.find(person => person.id === (roster === 'women' ? 'p01' : 'wp01'))
  : undefined;
const viewer: Profile = candidate
  ? { ...demoProfile, ...candidate, ...candidate.currentAssessment, displayName: candidate.alias }
  : { ...demoProfile, gender: 'man' };
const source = demoCommunity(() => viewer);
setMemberIdentity({ name: candidate?.alias || 'عبدالله' });
const relationshipCase = new URLSearchParams(location.search).get('delayedRelationship');
if (relationshipCase === 'invitation' || relationshipCase === 'none') {
  const inbox = source.inbox;
  let gate: Promise<Response> | undefined;
  source.inbox = async () => {
    await (gate ??= fetch('/__qa/discovery-relationship-gate'));
    const rows = await inbox();
    return relationshipCase === 'none' ? [] : rows.filter(row => row.direction === 'incoming' && row.status === 'pending');
  };
}
if (new URLSearchParams(location.search).has('holdDirectory')) {
  const discover = source.discover;
  source.discover = async options => {
    if (options.mode === 'all' && !options.subjectId) await fetch('/__qa/directory-gate');
    return discover(options);
  };
}
if(new URLSearchParams(location.search).has('luna')) source.lunaSearch=async()=>({summary:'أبحث عن شخص يحب القراءة والحياة الهادئة.',criteria:[{label:'القراءة',kind:'prefer'}],people:(await source.discover({mode:'all'})).slice(0,3)});
const noop = () => {};

function ExplorePreview() {
  const [tab, setTab] = useState<'discover' | 'curated' | 'inbox' | 'chats'>('discover');
  const [settings, setSettings] = useState(false);
  const [paused, setPaused] = useState(false);
  const show = (next: typeof tab) => { setTab(next); setSettings(false); };
  if (settings) return <div className="phone-app"><Settings source={source} state={null}
    demoMember={viewer} demo paused={paused} busy={false}
    onEdit={noop} onUpdateAssessment={olderAssessment} onMembership={noop} onToggle={()=>setPaused(value=>!value)}
    onDelete={noop} onExit={()=>show('discover')} onPrivacy={noop}>
    <MemberTabs source={source} active="settings" onHome={()=>show('curated')} onDiscover={()=>show('discover')}
      onInbox={()=>show('inbox')} onChats={()=>show('chats')} onAccount={()=>setSettings(true)}/>
  </Settings></div>;
  return <div className="phone-app"><AssessmentUpdate.Provider value={olderAssessment}>
    <Community source={source} tab={tab} onTab={setTab} viewerGender={viewer.gender}
      onMutual={noop} onConversationOpened={noop} onHome={() => setTab('curated')}
      onAccount={()=>setSettings(true)} paused={paused} onResume={()=>setPaused(false)} />
  </AssessmentUpdate.Provider></div>;
}

initializeDevicePreferences();
const tier=new URLSearchParams(location.search).get('tier')==='seriousness'?'seriousness':new URLSearchParams(location.search).get('tier')==='free'?'free':'premium';
const gift = new URLSearchParams(location.search).has('gift') ? noop : undefined;
createRoot(document.getElementById('root')!).render(<MembershipAccess.Provider value={{premium:tier!=='free',tier,gift,upgrade:()=>location.href='/tests/fixtures/membership-qa.html'}}><ExplorePreview /></MembershipAccess.Provider>);
