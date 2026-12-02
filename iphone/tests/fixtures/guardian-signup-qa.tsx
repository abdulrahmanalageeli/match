import { createRoot } from 'react-dom/client';
import { useRef, useState } from 'react';
import { GuidedApplication } from '../../src/onboarding/GuidedApplication';
import { GuardianRegistration, type GuardianSignupService } from '../../src/family/GuardianRegistration';
import { initialDraft, type ApplicationDraft } from '../../src/onboarding/draft';
import '../../src/design.css';
import '../../src/flows.css';
import '../../src/screens.css';
import '../../src/motion.css';
import '../../src/ambient.css';
import '../../src/mobile/keyboard.css';
import '../../src/onboarding/arrivalJourney.css';
import '../../src/onboarding/arrivalAssessments.css';
import '../../src/arrivalSurfaces.css';
import '../../src/typography.css';
import '../../src/onboarding/memberRegistrationTheme.css';
import '../../src/accessibility.css';
import { initializeKeyboardViewport } from '../../src/mobile/keyboardViewport';
import { initializeDevicePreferences } from '../../src/settings/preferences';

// Synthetic only: no account, no guardian service, no backend call.
if (import.meta.env.MODE !== 'demo') throw new Error('Run this fixture with --mode demo.');
initializeDevicePreferences();
const stopKeyboardViewport = initializeKeyboardViewport();
if (import.meta.hot) import.meta.hot.dispose(stopKeyboardViewport);

const calls: { action: string; username: string; displayName?: string }[] = [];
Object.assign(window, { guardianQaCalls: calls });
const service: GuardianSignupService = {
  async register({ username, displayName }) {
    calls.push({ action: 'register', username, displayName });
    await new Promise(resolve => setTimeout(resolve, 250));
    if (username === 'taken_name') throw Error('اسم المستخدم مستخدم. اختر اسمًا آخر.');
    return '0123456789abcdef0123456789abcdef';
  },
  async signIn(username) { calls.push({ action: 'signIn', username }); },
};

function GuardianSignupQa() {
  const draft = useRef<ApplicationDraft | null>(null);
  const [stage, setStage] = useState<'member' | 'guardian' | 'portal' | 'login' | 'closed'>('member');
  if (!draft.current) { draft.current = initialDraft('guardian-signup-qa', null); draft.current.step = 'identity'; }
  return <div className="phone-app">
    {stage === 'member' && <GuidedApplication initial={null} previouslyApproved={false} busy={false} includeCompatibility={false}
      defaultContact="qa@example.com" draftRef={draft} draftOwner="guardian-signup-qa"
      back={() => setStage('closed')} onPrivacy={() => {}} save={() => setStage('closed')} onGuardian={() => setStage('guardian')}/>}
    {stage === 'guardian' && <GuardianRegistration service={service} onBack={() => setStage('member')} onLogin={() => setStage('login')}
      onDone={() => setStage('portal')} onPrivacy={() => {}}/>}
    {stage === 'portal' && <p role="status" id="qa-result">دخل حساب الأهل إلى جسر الأهل</p>}
    {stage === 'login' && <p role="status" id="qa-result">دخول حساب أهل قائم</p>}
    {stage === 'closed' && <p role="status" id="qa-result">انتهت المعاينة</p>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<GuardianSignupQa/>);
