// Luna registration fixture: the real registration, opened straight at Luna's chapter for a fresh
// synthetic member. Served by tests/fixtures/luna-registration-server.mjs, which supplies a local
// scripted Luna, so nothing leaves the machine. Query: ?as=woman, ?keep (resume this tab's member), ?at=details|criteria (open a later chapter).
import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { demoCommunity, demoProfile } from '../../src/community/data';
import { membershipTermsVersion } from '../../src/auth/signupReturn';
import { GuidedApplication } from '../../src/onboarding/GuidedApplication';
import { initialDraft, type ApplicationDraft } from '../../src/onboarding/draft';
// The registration stores «سعودي» for both genders; only the label is feminine for women.
// The same stylesheets, in the same order, and the same device behaviour as src/main.tsx and App.tsx.
import '../../src/design.css';
import '../../src/flows.css';
import '../../src/screens.css';
import '../../src/motion.css';
import '../../src/mobile/keyboard.css';
import '../../src/onboarding/arrivalJourney.css';
import '../../src/onboarding/arrivalAssessments.css';
import '../../src/community/arrivalDiscovery.css';
import '../../src/community/arrivalChat.css';
import '../../src/arrivalSurfaces.css';
import '../../src/typography.css';
import '../../src/onboarding/memberRegistrationTheme.css';
import '../../src/accessibility.css';
import '../../src/mobile/nativeTouch.css';
import '../../src/compatibility/fitSheet.css';
import '../../src/ambient.css';
import { criterionLabels } from '../../src/compatibility/marriage';
import { initializeDevicePreferences } from '../../src/settings/preferences';
import { initializeKeyboardViewport } from '../../src/mobile/keyboardViewport';
import { initializeNativeTouch } from '../../src/mobile/nativeTouch';
initializeDevicePreferences();
initializeKeyboardViewport();
initializeNativeTouch();

const params = new URLSearchParams(location.search);
const woman = params.get('as') === 'woman';
const person = woman
  ? { first: 'سارة', birthDate: '1997-04-15', age: '29', nationality: 'سعودي', gender: 'woman' as const }
  : { first: 'خالد', birthDate: '1995-03-02', age: '31', nationality: 'سعودي', gender: 'man' as const };

type Account = { id: string; email: string; agreements: Record<string, unknown> };
function member(): { account: Account; draft: ApplicationDraft } {
  const saved = params.has('keep') && JSON.parse(sessionStorage.getItem('qa-account') || 'null');
  if (saved?.gender === person.gender) return { account: saved, draft: JSON.parse(sessionStorage.getItem('qa-draft') || 'null') ?? seed(saved) };
  // A new member every load: Luna starts from the beginning.
  const version = '2026-11-07-privacy';
  const account = { id: crypto.randomUUID(), email: `${person.gender}@example.test`, gender: person.gender, agreements: {
    adult: true, terms: true, privacy: true, sensitiveProfile: true, sensitivePublication: false, assessment: true, transcript: false,
    photo: false, safetyTextReview: false, version, registrationVersion: 'wudayn-entry-2026-11-23-v3', membershipTermsVersion,
    recordedAt: new Date().toISOString() } };
  sessionStorage.setItem('qa-account', JSON.stringify(account));
  sessionStorage.removeItem('qa-draft');
  return { account, draft: seed(account) };
}
// What the basics chapters leave behind, in the app's own draft shape.
function seed(account: Account): ApplicationDraft {
  const draft = initialDraft(account.id, null);
  // ?at=details or ?at=criteria opens a later chapter; criteria arrive answered with three hard requirements.
  const at = params.get('at') === 'details' ? 'details' : params.get('at') === 'criteria' ? 'criteria' : 'compatibility';
  const partnerCriteria = at === 'criteria' ? { ...Object.fromEntries(Object.keys(criterionLabels).map(key => [key, { mode: 'any' }])),
    nationality: { mode: 'require', values: ['سعودي'] }, maritalStatus: { mode: 'require', values: ['never_married'] }, smoking: { mode: 'require', target: 'never' } } : undefined;
  return { ...draft, step: at, consent: true,
    permissions: { version: String(account.agreements.version), sensitiveProfile: true, sensitivePublication: false, assessment: true },
    answers: { ...draft.answers, displayName: person.first, firstName: person.first, lastName: 'الناصر', gender: person.gender, city: 'الرياض',
      contact: account.email, birthDate: person.birthDate, age: person.age,
      marriageBasics: { nationality: person.nationality, maritalStatus: 'never_married', ...(at === 'details' ? { heightCm: 165, weightKg: 60, skinTone: 'tone_3', dressStyle: 'hijab', dressFlexibility: 'keep',
        spokenLanguages: ['العربية'], preferredLanguage: 'العربية', languageOpenness: 'flexible', tribalBackground: 'non_tribal', marriageTimeline: 'three_to_six_months', meetingPreference: 'family_before_formal' } : {}) }, ...(partnerCriteria ? { partnerCriteria } : {}) } as ApplicationDraft['answers'] };
}

const portraitSource = demoCommunity(() => demoProfile, false);
const start = member();

function Registration() {
  const [submitted, setSubmitted] = useState(false);
  const draft = useRef<ApplicationDraft | null>(start.draft);
  Object.assign(window, { __lunaDraft: draft });
  const { account } = start;
  if (submitted) return <main className="app-screen" style={{ padding: 24 }}><h1>تم إرسال الملف</h1><p><a href={location.pathname + location.search.replace(/[?&]keep\b/, '')}>ابدأ من جديد</a></p></main>;
  return <GuidedApplication initial={null} previouslyApproved={false} busy={false} back={() => location.reload()} onPrivacy={() => {}}
    portraitSource={portraitSource} defaultContact={account.email} accountAgreements={account.agreements as never} draftOwner={account.id} draftRef={draft}
    interviewAuth={{ token: account.id }} save={(profile, portrait, _policy, provenance) => {
      Object.assign(window, { __submitted: { profile: { ...profile, _answerProvenance: provenance }, photo: portrait && { blur: portrait.blur } } });
      setSubmitted(true);
    }}/>;
}
createRoot(document.getElementById('root')!).render(<div className="phone-app" lang="ar" dir="rtl"><Registration/></div>);
