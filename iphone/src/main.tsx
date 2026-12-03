import { createRoot } from 'react-dom/client'
import { lazy, Suspense } from 'react'
import App from './App'
import { ReleaseGate } from './release/ReleaseGate'
import { readRecoveryLink, cleanRecoveryUrl } from './auth/passwordRecovery'
import { readSignupReturn } from './auth/signupReturn'
import { ConnectionNotice } from './community/ConnectionNotice'
import { CapturePrivacyHost } from './privacy/CapturePrivacy'
import './design.css'
import './flows.css'
import './screens.css'
import './motion.css'
import { initializeDevicePreferences } from './settings/preferences'
import { AppBoundary, initializeFaultReporting } from './monitoring'
import { initializeKeyboardViewport } from './mobile/keyboardViewport'
import { initializeEdgeBack } from './mobile/edgeBack'
import { initializeSafeAreaLight } from './mobile/safeAreaLight'
import { initializeNativeTouch } from './mobile/nativeTouch'
import './mobile/keyboard.css'
import './onboarding/arrivalJourney.css'
import './onboarding/arrivalAssessments.css'
import './community/arrivalDiscovery.css'
import './community/arrivalChat.css'
import './arrivalSurfaces.css'
import './typography.css'
import './onboarding/memberRegistrationTheme.css'
import './accessibility.css';
import './mobile/nativeTouch.css'
import './compatibility/fitSheet.css'

document.documentElement.lang='ar'
document.documentElement.dir='rtl'
const entryUrl = new URL(window.location.href)
const recoveryLink = readRecoveryLink(entryUrl.href)
const signupReturn = !recoveryLink ? readSignupReturn(entryUrl.href) : null
// Recovery capabilities are captured and removed before any entry screen mounts.
if (recoveryLink) window.history.replaceState(null, '', cleanRecoveryUrl(entryUrl.href))
// Signup callbacks never persist URL tokens or silently sign into another account.
if (signupReturn) window.history.replaceState(null, '', entryUrl.pathname)
initializeDevicePreferences()
initializeFaultReporting()
const stopNativeTouch = initializeNativeTouch()
if (import.meta.hot) import.meta.hot.dispose(stopNativeTouch)
const stopKeyboardViewport = initializeKeyboardViewport()
const stopEdgeBack = initializeEdgeBack()
if (import.meta.hot) import.meta.hot.dispose(stopEdgeBack)
if (import.meta.hot) import.meta.hot.dispose(stopKeyboardViewport)
const stopSafeAreaLight = initializeSafeAreaLight()
if (import.meta.hot) import.meta.hot.dispose(stopSafeAreaLight)
const GuardianPortal = lazy(() => import('./family/GuardianPortal').then(module => ({ default: module.GuardianPortal })))
const familyEntry = !recoveryLink && !signupReturn && entryUrl.searchParams.get('family') === '1'
const testerEntry = !recoveryLink && !signupReturn && !familyEntry && entryUrl.searchParams.get('test') === '1'
if (testerEntry) {
  entryUrl.searchParams.delete('test')
  entryUrl.searchParams.delete('actor')
  window.history.replaceState(null, '', entryUrl.pathname + entryUrl.search + entryUrl.hash)
}
const familyInvite = familyEntry ? new URLSearchParams(entryUrl.hash.slice(1)).get('invite') ?? undefined : undefined
// Invitation capabilities stay out of server logs and leave the address bar after capture.
// Preserve Supabase auth callback fragments for the guardian client to consume.
if (familyInvite) { entryUrl.hash = ''; window.history.replaceState(null, '', entryUrl.pathname + entryUrl.search) }
const releaseResumeHint = recoveryLink ? 'بعد التحديث، افتح رابط استعادة الحساب مرة أخرى.'
  : familyInvite ? 'بعد التحديث، افتح رابط دعوة الأهل مرة أخرى.' : undefined
createRoot(document.getElementById('root')!).render(<AppBoundary><ReleaseGate resumeHint={releaseResumeHint}>{recoveryLink ? <App recoveryLink={recoveryLink}/> : signupReturn ? <App signupReturn={signupReturn}/> : familyEntry
  ? <Suspense fallback={<main className="flow-frame" dir="rtl"><a href={entryUrl.pathname}>العودة إلى وُدَين</a><p role="status">جارٍ فتح غرفة الأهل…</p></main>}><GuardianPortal inviteToken={familyInvite} onExit={() => window.location.assign(window.location.pathname)} /></Suspense>
  : <App openLogin={testerEntry}/>}<ConnectionNotice/><CapturePrivacyHost/></ReleaseGate></AppBoundary>)
