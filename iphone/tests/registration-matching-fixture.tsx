import React, { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { demoCommunity, demoProfile } from '../src/community/data';
import { Auth } from '../src/Screens';
import {membershipTermsVersion} from '../src/auth/signupReturn';
import { GuidedApplication } from '../src/onboarding/GuidedApplication';
// The same stylesheets, in the same order, and the same device behaviour as src/main.tsx and App.tsx,
// so registration renders here as it does in the app.
import '../src/design.css';
import '../src/flows.css';
import '../src/screens.css';
import '../src/motion.css';
import '../src/mobile/keyboard.css';
import '../src/onboarding/arrivalJourney.css';
import '../src/onboarding/arrivalAssessments.css';
import '../src/community/arrivalDiscovery.css';
import '../src/community/arrivalChat.css';
import '../src/arrivalSurfaces.css';
import '../src/typography.css';
import '../src/onboarding/memberRegistrationTheme.css';
import '../src/accessibility.css';
import '../src/mobile/nativeTouch.css';
import '../src/compatibility/fitSheet.css';
import '../src/ambient.css';
import { initializeDevicePreferences } from '../src/settings/preferences';
import { initializeKeyboardViewport } from '../src/mobile/keyboardViewport';
import { initializeNativeTouch } from '../src/mobile/nativeTouch';
initializeDevicePreferences();
initializeKeyboardViewport();
initializeNativeTouch();

const portraitSource = demoCommunity(() => demoProfile, false);

function Registration() {
  const [account, setAccount] = useState(() => JSON.parse(sessionStorage.getItem('qa-account') || 'null'));
  const [submitted, setSubmitted] = useState(false);
  const draft = useRef(null);
  if (submitted) return <h1>تم إرسال الملف</h1>;
  if (!account) return <Auth ready login={false} busy={false} back={() => {}} switchMode={() => {}} onSocial={() => {}} onDemo={() => {}} onPrivacy={() => {}} onPhoneVerified={() => {}}
    submit={(email, _password, agreements, proof) => {
      if (!proof?.phoneProof) throw Error('Missing test SMS confirmation');
      const account = { email, agreements: {...agreements, membershipTermsVersion, recordedAt:new Date().toISOString()}, id: crypto.randomUUID() };
      sessionStorage.setItem('qa-account', JSON.stringify(account));
      setAccount(account);
    }}/>;
  return <GuidedApplication initial={null} previouslyApproved={false} busy={false} back={() => {}} onPrivacy={() => {}}
    portraitSource={portraitSource} defaultContact={account.email} accountAgreements={account.agreements} draftOwner={account.id} draftRef={draft}
    interviewAuth={{ token: account.id }} registrationRecord save={(profile, portrait, _policy, provenance, readiness, integrity, record) => {
      Object.assign(window, {__submitted: {account: {id: account.id, email: account.email, agreements: account.agreements}, profile: {...profile, _answerProvenance:provenance, _membershipReadiness:readiness, _applicationIntegrity:integrity, _registrationRecord:record}, photo: portrait && {blur: portrait.blur, revealPolicy: portrait.revealPolicy}, photoStatus: portrait?.staged?.status}});
      setSubmitted(true);
    }}/>;
}
createRoot(document.getElementById('root')!).render(<div className="phone-app" lang="ar" dir="rtl"><Registration/></div>);
