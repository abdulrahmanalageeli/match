// Registration-only styles first, so they keep their place ahead of this screen's other CSS.
import { HeardAboutChips } from '../growth/HeardAboutChips';
import './registrationIntake.css';
import { matchingEditChanged, matchingEditDate, restoreMatchingAnswers } from './profileEditPolicy';
import { MemberNameFields } from './MemberNameFields';
import { writingNotes, type WritingNotes } from './PrivateWritingNotes';
import { privateNextStep } from '../interview/privateNextStep';
import { interviewWritingDrafts } from '../interview/writingDraft';
import { assessmentReviewStore } from '../interview/assessmentReview';
import {marriagePlanKeys,marriagePlanQuestions,marriagePlanLabel,matchingPublicPlans} from '../compatibility/marriagePlans';
import { applicableFamilyAnswers } from './familyContext';
import { SignupBasicsSlides, signupSlideCount, prefersReducedMotion, viewTransitionStarter, focusAfterFrame, type SignupSlidesHandle } from './SignupBasicsSlides';
import { RegistrationProgress, type RegistrationStep } from './RegistrationProgress';
import { CriteriaSteps } from './CriteriaSteps';
import { LogoHero } from './LogoHero';
import { ChapterArt } from './ChapterArt';
import { JourneyPreview, type JourneyStage } from './JourneyPreview';
import { flushSync } from 'react-dom';
import { MensPhotoChoice } from './MensPhotoChoice';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject, type TouchEvent as ReactTouchEvent } from "react";
import { ArrowLeft, ArrowRight, BookOpen, Check, CheckCheck, ChevronLeft, Feather, HeartHandshake, LockKeyhole, MapPin, Pencil, ShieldCheck, Sparkles, UserRound, UsersRound, X } from "../BrandIcons";
import { Brand } from "../Brand";
import { MotionPressButton, MotionReveal } from '../motion/Reanimated';
import { Sheet } from '../community/Sheet';
import { CompatibilityFields, InterestPicker } from "../compatibility/CompatibilityFields";
import { assessmentVersion as currentAssessmentVersion, practicalAnswerKeys, hasPartnerQuestion, applicableDimensions, dimensionsForVersion, categories, interests } from "../compatibility/model";
import type { Profile, PortraitRevealPolicy } from "../types";
import { arabicNumber, chapters, initialDraft, isFamilyManaged, profileBaseline, toProfile, validateStep, withSignupPreferredLanguage, type Answers, type ApplicationDraft, type Chapter, type Issue } from "./draft";
import { ageFromBirthday, latestAdultBirthday } from "../profile/birthday";
import { SheetChoiceSelect as ChoiceSelect } from '../ui/SheetChoiceSelect';
import { ageOptions, cityOptions, educationOptions, professionOptions } from '../profile/profileOptions';
import { intakeVault, pendingIntake, accountDraftsAvailable } from "./persistence";
import "./onboarding.css";
import { MarriageBasicsFields, PartnerCriteriaFields, PersonalityFields, maritalLabels, tribalLabels, smokingLabels } from "./MarriageFields";
import { partnerTraitQuestions, partnerTraitRanges, personalityQuestionsFor, personalityProfile } from "../compatibility/personality";
import { meetingFromNextStep, sharedLanguageModeFor, mahrRanges, criteriaModes, criterionLabels, requiredCriteriaFor, validPartnerCriteria, polygynyLabels, religiousAffiliationLabels, prayerPracticeLabels, marriageTimelineLabels, meetingPreferenceLabels } from "../compatibility/marriage";
import { dressStyles, dressFlexibilities, skinTones } from "../compatibility/appearance";
import { ProfilePhotoChoice } from "./ProfilePhotoChoice";
import type { PortraitDraft } from '../photos/portraitPreparation';
import { discardStagedPortrait, resumeStagedPortrait } from '../photos/stagedPortrait';
import type { CommunitySource } from '../community/data';
import { emptyConsents, recordedAccountAgreements, restorePublicationConsent, applyConsentChoices, publicSensitiveFields, withoutSensitive, withoutAssessment, type SignupConsents } from '../legal/consent';
import { APPLICATION_INTEGRITY_VERSION, applicationIntegrityRule } from '../legal/versions';
import { REGISTRATION_RECORD_VERSION, noteCard, noteIdentityEdit, notePaste, registrationRecordAgreement, registrationSignals, type RegistrationSignals } from './registrationSignals';
import { ConsentChoice, ConsentGate, SignupConsentReview } from '../legal/ConsentChoices';
import { ProfilePreview, ProfileStudio, ProfilePortraitPreview, editorTitles, type StoryPart } from './ProfileStudio';
import { ProfilePromptFields } from './ProfilePromptFields';
import { SupportContact } from '../help/SupportContact';
import { KeyboardDismiss } from '../mobile/KeyboardDismiss';
import { feedback } from '../feedback/haptics';
import { BeenaFields } from '../beena/BeenaFields';
import { beenaScenarios } from '../beena/model';
import { InterviewEntry, InterviewPanel } from '../interview/InterviewPanel';
import { applyInterviewAnswers } from '../interview/model';
import { markLunaFields, manualLunaFields, restoreLunaFields, retractLunaFields, type LunaDraftFields } from './lunaDraftFields';
import { applyProfileProposals, profileContextFromAnswers, type ProfileProposal } from '../interview/profileCapture';
import { assessmentContextFromAnswers } from '../interview/assessmentContext';
import { applyAssessmentDraftChoices, restoreAssessmentReceipt } from './assessmentDraft';
import { HybridAssessment, sessionSteps } from '../interview/HybridAssessment';
import { buildProfileAnswerProvenance, type ProfileAnswerProvenance } from '../interview/profileProvenance';
import { requestInterview, type InterviewAuth } from '../interview/api';
import type { InterviewDocument } from '../interview/types';
import { currentRegistrationReceipt, type SignupAgreements } from '../auth/signupReturn';
import { familyAttestationVersion, familyVoice } from '../family/managed';
import './journey.css';
import './registration-fields.css';
import './post-luna.css';
import { ReadinessStep, ReadinessResult } from './ReadinessStep';
import { readinessComplete, readinessConflicts, type MembershipReadiness as Readiness } from './membershipReadiness';

export type { ApplicationDraft } from "./draft";

type Props = {
  initial: Profile | null;
  previouslyApproved: boolean;
  nextPublicProfileEditAt?: string | null;
  nextCompatibilityEditAt?: string | null;
  profileReviewPending?: boolean;
  busy: boolean;
  back: () => void;
  onPrivacy: () => void;
  save: (p: Profile, portrait?:PortraitDraft|null, portraitPolicy?:PortraitRevealPolicy, provenance?:ProfileAnswerProvenance[], readiness?:Readiness, integrity?:typeof APPLICATION_INTEGRITY_VERSION, record?: { agreement: typeof REGISTRATION_RECORD_VERSION; signals: RegistrationSignals }) => void;
  portraitSource?:CommunitySource|null;
  preview?:boolean;
  exitPreview?: () => void;
  startAt?:Chapter; supportField?:string;
  includeCompatibility?: boolean;
  draftRef?: RefObject<ApplicationDraft | null>;
  draftOwner?: string;
  demo?: boolean;
  /** Offer «وليّ أمر أو أحد الأهل؟» on the first step. Only where the server accepts family-managed profiles. */
  familyRegistration?: boolean;
  /** The server records the member's agreement to keep the application for review (and its interaction counts). */
  registrationRecord?: boolean;
  interviewAuth?: InterviewAuth | null;
  accountAgreements?: SignupAgreements | null;
  defaultContact?: string;
};

const chapterIcons = { identity: UserRound, story: Feather, details: UserRound, avatar: ShieldCheck, criteria: HeartHandshake, compatibility: Sparkles, personality: Sparkles, beena: BookOpen, preferences: HeartHandshake, readiness: ShieldCheck, review: CheckCheck };
const appearanceNames = Object.fromEntries([...skinTones, ...dressStyles, ...dressFlexibilities].map(option => [option.value, option.label]));
const chapterFields: Partial<Record<Chapter,(keyof Answers)[]>> = {
  identity:['firstName','lastName','displayName','birthDate','age','gender','city'], story:['interestIds','profession','bio','education','marriageIntent','lookingFor','valuesStatement','lifeTogether'],
  details:['marriageBasics'], avatar:['publicAvatar','portrait'], criteria:['partnerCriteria'],
  compatibility:['surveyAnswers','hardRequirements','priorityCategories'], personality:['personalityAnswers'],
  beena:['beena'],
  preferences:['preferredMinAge','preferredMaxAge','familyPreference','contact'],
};

const registrationMilestones = [
  { key: 'basics', label: 'الأساسيات', chapters: ['identity'] },
  { key: 'assessment', label: 'جلسة التوافق', chapters: ['compatibility'] },
  { key: 'details', label: 'تفاصيلك', chapters: ['details'] },
  { key: 'criteria', label: 'معايير الشريك', chapters: ['criteria', 'preferences'] },
  { key: 'profile', label: 'ملفك وصورتك', chapters: ['story', 'avatar'] },
  { key: 'review', label: 'المراجعة', chapters: ['readiness','review'] },
] as const satisfies ReadonlyArray<{ key: string; label: string; chapters: readonly Chapter[] }>;

import { launchEvent } from '../launchEvents';

function prepareDraft(draft: ApplicationDraft, value: string | undefined, guidedSignup: boolean): ApplicationDraft {
  const answers = applicableFamilyAnswers(draft.answers);
  draft = { ...draft, answers: guidedSignup ? withSignupPreferredLanguage(answers) : answers };
  const contact = value?.trim();
  if (!contact || draft.baseline !== 'new' || draft.answers.contact.trim()) return draft;
  return { ...draft, answers: { ...draft.answers, contact } };
}

function SavedPreference({saved, summary, label, value, children}: {saved:boolean; summary:string; label?:string; value?:string; children:ReactNode}) {
  const [savedOnEntry] = useState(saved);
  if (!saved || !savedOnEntry) return <>{children}</>;
  // A saved answer reads as one row of its group, like every picker row: the question, the answer, a chevron.
  return <details className="nf-intake-review-group nf-pref-saved"><summary className="nf-sheet-choice-row" aria-label={summary}>
    <span className="nf-sheet-choice-label">{label ?? summary}</span>{value && <span className="nf-sheet-choice-value">{value}</span>}<ChevronLeft size={17} aria-hidden="true"/>
  </summary>{children}</details>;
}

function ReviewAudience({ registration }: { registration: boolean }) {
  const [open, setOpen] = useState(false);
  const title = 'ما يراه الآخرون وما يبقى خاصًا';
  const explanation = <>
    <p>يرى الأعضاء المؤهلون اسمك المعروض وعمرك ومدينتك ومهنتك ونبذتك واهتماماتك، والتفاصيل العامة التي كتبتها عن الدراسة وما تبحث عنه وقيمك واحتياجاتك والحياة المشتركة ونيّتك من التعارف وتفضيل إشراك الأهل.</p>
    <p>تظهر أيضًا التفاصيل الاختيارية التي وافقت على مشاركتها عن المظهر واللباس والخلفية والعائلة والزواج والتعدد والدين، وصورة ملفك بدرجة التمويه المختارة أو الصورة الرمزية. الانفتاح على النقاش ليس التزامًا بالتغيير.</p>
    <p>ما نعرض إجاباتك الخاصة ولا شروطك في شريك حياتك للأعضاء. تظهر مؤشرات التوافق بعد ما تكتمل إجابات الطرفين، ولا تتنبأ بنجاح الزواج.</p>
    <p>تظهر وسيلة التواصل في الترشيح الخاص بعد موافقتكما معًا.</p>
  </>;
  const row = <><ShieldCheck size={17} aria-hidden="true"/><span>{title}</span><ChevronLeft size={16} aria-hidden="true"/></>;

  if (!registration) return <details className="nf-intake-audience" aria-label="ما يراه الآخرون"><summary>{row}</summary>{explanation}</details>;
  return <div className="nf-intake-audience nf-registration-audience">
    <MotionPressButton type="button" className="nf-registration-audience-trigger" aria-haspopup="dialog" aria-expanded={open}
      onClick={event => { event.currentTarget.focus({ preventScroll: true }); setOpen(true); }}>{row}</MotionPressButton>
    {open && <Sheet title={title} className="nf-registration-audience-sheet" localBack swipeToDismiss onClose={() => setOpen(false)}>
      <div className="nf-registration-audience-copy">{explanation}</div>
    </Sheet>}
  </div>;
}

function ReviewGroup({ title, edit, children, visible=true, expanded=false }: { title: string; edit: () => void; children: ReactNode; visible?:boolean; expanded?:boolean }) {
  if(!visible)return null;
  return (
    <details className="nf-intake-review-group" open={expanded||undefined}>
      <summary><span>{title}</span><ChevronLeft size={16} aria-hidden="true"/></summary>
      <div className="nf-review-group-content">{children}<button className="nf-review-edit" type="button" onClick={edit} aria-label={"تعديل " + title}><Pencil size={13} aria-hidden="true" /> تعديل هذا القسم</button></div>
    </details>
  );
}

// A restored server session determines the questionnaire for its application.
function interviewDraftVersion(p: Answers, legacy: boolean): Answers {
  const version = legacy ? 'marriage-v3' : 'marriage-v4';
  const personalityVersion = legacy ? 'personality-v1' : 'personality-v2';
  if (p.assessmentVersion === version && p.personalityVersion === personalityVersion) return p;
  const topics = dimensionsForVersion(version);
  const ids = new Set(topics.flatMap(d => practicalAnswerKeys(d, version)));
  return {...p, assessmentVersion:version, personalityVersion,
    surveyAnswers:Object.fromEntries(Object.entries(p.surveyAnswers ?? {}).filter(([id]) => ids.has(id))),
    hardRequirements:p.hardRequirements?.filter(id => hasPartnerQuestion(id, version) && topics.some(d => d.id === id && d.hardAllowed)),
    personalityAnswers:p.personalityVersion === personalityVersion ? p.personalityAnswers : {},
  };
}

const domainNumber = new Intl.NumberFormat('ar-SA',{ maximumFractionDigits: 1 });
function PartnerTraitFields({ p, update }: { p: Answers; update: (values: Partial<Answers>) => void }) {
  return <fieldset className="nf-partner-traits"><legend>ما الذي ترتاح له في شخصية شريكك؟</legend>
    <p>اختياري. حدّد ما يهمك فقط. نقارن اختيار كل طرف بوصف الآخر لنفسه.</p>
    <div className="nf-partner-traits-list">{partnerTraitQuestions.map(q => <ChoiceSelect key={q.id} label={q.label} value={p.personalityAnswers?.[q.id] ?? 'flexible'}
      options={[{ value: 'flexible', label: 'مرن · لا تفضيل محدد' }, ...partnerTraitRanges.map((r, i) => ({value: r.code, label: q.options[i]}))]}
      onChange={value => {
        const answers = { ...p.personalityAnswers };
        if (value === 'flexible') delete answers[q.id];
        else answers[q.id] = value;
        update({ personalityAnswers: answers });
      }}/> )}</div>
  </fieldset>;
}

function PublicPlanChoices({ p, update }: { p:Answers; update:(values:Partial<Answers>) => void }) {
  const suggested = matchingPublicPlans(p.assessmentVersion, p.surveyAnswers);
  const [offered] = useState(() => marriagePlanKeys.filter(key => suggested[key] && !p.marriageBasics?.[key]));
  const available = offered.filter(key => suggested[key] && (!p.marriageBasics?.[key] || p.marriageBasics[key] === suggested[key]));
  if (!available.length) return null;
  return <details className="nf-story-more"><summary>من اختياراتك في جلسة التوافق</summary>
    <p>اختر اللي تحب يظهر في ملفك. تقدر تتركها خاصة.</p>
    {available.map(key => <label key={key} className="nf-consent-choice">
      <input type="checkbox" checked={p.marriageBasics?.[key] === suggested[key]}
        onChange={event => update({marriageBasics:{...p.marriageBasics, [key]:event.target.checked ? suggested[key] : undefined}})}/>
      <span><strong>{marriagePlanQuestions[key].label}</strong><small>{marriagePlanLabel(key,suggested[key])}</small></span>
    </label>)}
  </details>;
}

function TraitProfile({ answers }: { answers: Answers }) {
  const domains = personalityProfile(answers.personalityVersion, answers.personalityAnswers);
  if (!domains.length) return null;
  return <dl className="nf-review-styles" aria-label="محاور شخصيتي">{domains.map(domain =>
    <div key={domain.id}><dt>{domain.label}</dt><dd>{domainNumber.format(domain.mean)} من ٥ <small>الطرف الأعلى للمقياس: {domain.upperAnchor}</small></dd></div>)}</dl>;
}

function Review({ p, original, edit, withCompatibility, registration = false, changed, portraitChange, portraitSource, portraitPolicy, sensitivePublication }: { p: Answers; original?:Answers; edit: (step: Chapter) => void; withCompatibility: boolean; registration?:boolean; changed?:Set<Chapter>; portraitChange?:PortraitDraft|null; portraitSource?:CommunitySource|null; portraitPolicy?:PortraitRevealPolicy; sensitivePublication:boolean }) {
  const groupProps=(step:Chapter)=>({visible:!changed||changed.has(step),expanded:changed?.size===1});
  const photoUrl=portraitChange===null?null:portraitChange?.url;
  const hasPortrait=Boolean(photoUrl||(photoUrl!==null&&p.portrait));
  const reveal=portraitChange?.revealPolicy??portraitPolicy??p.portrait?.revealPolicy??'never';
  const chosen = interests.filter(item => p.interestIds?.includes(item.id));
  const priorities = categories.filter(item => p.priorityCategories?.includes(item.id));
  const dimensions = applicableDimensions(p.assessmentVersion,p.surveyAnswers,p.marriageBasics?.childrenCount,p.partnerCriteria?.children);
  const personalityQuestions = personalityQuestionsFor(p.personalityVersion);
  const requirements = dimensions.filter(item => p.hardRequirements?.includes(item.id));
  const styles = dimensions.flatMap(dimension => {
    const self = dimension.options.find(option => option.code === p.surveyAnswers?.[dimension.id]);
    const partner = hasPartnerQuestion(dimension.id, p.assessmentVersion) && dimension.options.find(option => option.code === p.surveyAnswers?.[dimension.partnerId]);
    return [self && { key: dimension.id, label: dimension.selfPrompt, value: self.self },
      partner && { key: dimension.partnerId, label: dimension.partnerPrompt, value: partner.partner }].filter(item => !!item);
  });
  const criteria = (Object.keys(criterionLabels) as Array<keyof typeof criterionLabels>).map(key => ({
    key,
    label: criterionLabels[key],
    criterion: p.partnerCriteria?.[key],
    needsAnswer: p.partnerCriteria?.[key] ? !validPartnerCriteria({[key]:p.partnerCriteria[key]},p.marriageBasics)
      : // Registration requires the sensitive-details consent, so its two criteria are always asked there.
      registration && requiredCriteriaFor(p.gender, true).includes(key),
  }));
  const unansweredCriteria = criteria.filter(item => item.needsAnswer).map(item => item.label);
  const flexibleCriteria = criteria.filter(item => item.criterion?.mode === 'any' && !item.needsAnswer).map(item => item.label);
  const unspecifiedCriteria = criteria.filter(item => !item.criterion && !item.needsAnswer &&
    (p.gender === 'man' || !['dressStyle','dressFlexibility'].includes(item.key))).map(item => item.label);
  return (
    <div className="nf-intake-reviews">
      <ReviewGroup title="الأساسيات" edit={() => edit("identity")} {...groupProps('identity')}>
        {original ? <dl className="pe-review-list">
          {([['displayName','الاسم المعروض'],['firstName','الاسم الأول'],['lastName','اسم العائلة'],['birthDate','تاريخ الميلاد'],['gender','الجنس'],['city','مدينة الإقامة']] as const).filter(([key])=>p[key]!==original[key]).map(([key,label])=><div key={key}><dt>{label}</dt><dd dir="auto">{key==='gender'?(p.gender==='woman'?'امرأة':'رجل'):p[key]||'لم يُحدّد'}</dd></div>)}
        </dl> : <><strong className="nf-review-alias" dir="auto">{p.displayName}</strong>
        <p className="nf-review-meta"><MapPin size={14} aria-hidden="true" />{p.city}<span aria-hidden="true">·</span>{arabicNumber(Number(p.age))} عامًا<span aria-hidden="true">·</span>{p.gender === "woman" ? "امرأة" : "رجل"}</p></>}
      </ReviewGroup>
      <ReviewGroup title="تفاصيلك الشخصية" edit={() => edit("details")} {...groupProps('details')}>
        <p>{sensitivePublication?'اخترت عرض التفاصيل الحساسة للأعضاء المؤهلين.':'التفاصيل الحساسة أدناه خاصة؛ لن تظهر للأعضاء ما لم توافق على عرضها.'}</p>
        {p.marriageBasics?.heightCm && <p>الطول: {arabicNumber(p.marriageBasics.heightCm)} سم</p>}
        {p.marriageBasics?.weightKg && <p>الوزن: {arabicNumber(p.marriageBasics.weightKg)} كجم</p>}
        {p.marriageBasics?.spokenLanguages?.length ? <p>اللغات: {p.marriageBasics.spokenLanguages.join(' · ')}</p> : null}
        {p.marriageBasics?.preferredLanguage && <p>لغة التواصل المفضلة: {p.marriageBasics.preferredLanguage}</p>}
        {p.marriageBasics?.nationality && <p>الجنسية: {p.marriageBasics.nationality}</p>}
        {p.marriageBasics?.originCity && <p>مدينة الأصل: {p.marriageBasics.originCity}</p>}
        {p.marriageBasics?.hobbies?.length ? <p>هواياتي: {p.marriageBasics.hobbies.join(' · ')}</p> : null}
        {marriagePlanKeys.map(key=>{const label=marriagePlanLabel(key,p.marriageBasics?.[key]);return label?<p key={key}>{marriagePlanQuestions[key].label}: {label}</p>:null;})}
        {p.marriageBasics?.tribalBackground && p.marriageBasics.tribalBackground !== 'prefer_not_to_say' && <p>الخلفية القبلية: {tribalLabels[p.marriageBasics.tribalBackground]}{p.marriageBasics.tribeName ? " — " + p.marriageBasics.tribeName : ""}</p>}
        {p.marriageBasics?.maritalStatus && <p>الحالة الاجتماعية: {maritalLabels[p.marriageBasics.maritalStatus]}</p>}
        {p.marriageBasics?.maritalStatus === 'married' && p.marriageBasics.currentWives !== undefined && <p>عدد الزوجات حاليًا: {arabicNumber(p.marriageBasics.currentWives)}</p>}
        {p.marriageBasics?.polygynyPreference && p.marriageBasics.polygynyPreference !== 'prefer_not_to_say' && <p>الموقف من التعدد: {p.gender === 'woman' ? ({not_open:'لا أقبل التعدد',open_to_discussion:'منفتحة على النقاش',open:'منفتحة على التعدد'})[p.marriageBasics.polygynyPreference] : polygynyLabels[p.marriageBasics.polygynyPreference]}</p>}
        {p.marriageBasics?.religiousAffiliation && p.marriageBasics.religiousAffiliation !== 'prefer_not_to_say' && <p>المذهب: {religiousAffiliationLabels[p.marriageBasics.religiousAffiliation]}</p>}
        {p.marriageBasics?.prayerPractice && p.marriageBasics.prayerPractice !== 'prefer_not_to_say' && <p>الصلاة في حياتي: {prayerPracticeLabels[p.marriageBasics.prayerPractice]}</p>}
        {p.marriageBasics?.marriageTimeline && <p>توقيت إتمام الزواج: {marriageTimelineLabels[p.marriageBasics.marriageTimeline]}</p>}
        {p.marriageBasics?.meetingPreference && <p>تفضيل اللقاء: {meetingPreferenceLabels[p.marriageBasics.meetingPreference]}</p>}
        {p.marriageBasics?.childrenCount !== undefined && <p>عدد الأبناء: {p.marriageBasics.childrenCount === 0 ? 'دون أبناء' : arabicNumber(p.marriageBasics.childrenCount)}</p>}
        {p.marriageBasics?.smoking && <p>التدخين: {smokingLabels[p.marriageBasics.smoking]}</p>}
        {p.marriageBasics?.skinTone && <p>البشرة: <span className="nf-review-skin" style={{ backgroundColor: skinTones.find(t => t.value === p.marriageBasics?.skinTone)?.color }} aria-hidden="true" />{appearanceNames[p.marriageBasics.skinTone]}</p>}
        {p.marriageBasics?.dressStyle && <p>اللباس الحالي: {appearanceNames[p.marriageBasics.dressStyle]}</p>}
        {p.marriageBasics?.dressFlexibility && <p>مناقشة اللباس: {appearanceNames[p.marriageBasics.dressFlexibility]}</p>}
        {!Object.values(p.marriageBasics ?? {}).some(v => v !== undefined && v !== "" && v !== 'prefer_not_to_say') && <p>لم تضف تفاصيل اختيارية.</p>}
      </ReviewGroup>
      {<ReviewGroup title="صورة ملفك" edit={() => edit("avatar")} {...groupProps('avatar')}>
        <div className="nf-review-avatar"><div className="nf-studio-avatar nf-review-portrait"><ProfilePortraitPreview answers={{...p,publicAvatar:sensitivePublication?p.publicAvatar:null}} photoUrl={photoUrl} portraitSource={portraitSource}/></div><p>{hasPortrait ? <>صورتك كما ستظهر للأعضاء المؤهلين.<br/>درجة التمويه: {arabicNumber(portraitChange?.blur??p.portrait?.blur??0)}٪</> : p.publicAvatar&&sensitivePublication ? <>{appearanceNames[p.publicAvatar.style]} · {appearanceNames[p.publicAvatar.skinTone]}<br/>رسم توضيحي يظهر في ملفك، دون صورة شخصية.</> : <>سيظهر حرف من اسمك. عرض الرسم الذي يعكس البشرة يحتاج إلى موافقتك على عرض التفاصيل الحساسة.</>}</p></div>
        {hasPortrait&&<p>إزالة التمويه: {{never:'لا تُزال تلقائيًا',matched:'بعد قبول طلب التعارف',serious:'عند مناقشة أساسيات الزواج',family:'عند الاتفاق على التواصل مع الأهل'}[reveal]}{reveal!=='never'&&' · للطرف المؤهل فقط، مع حفظ نسخة واضحة خاصة.'}</p>}
      </ReviewGroup>}
      {withCompatibility && <ReviewGroup title="تفضيلات الشريك الخاصة" edit={() => edit("criteria")} {...groupProps('criteria')}>
        {unansweredCriteria.length > 0 && <p><strong>تحتاج إجابة</strong> · {unansweredCriteria.join('، ')}</p>}
        {criteria.map(({key, label, criterion, needsAnswer}) => {
          if (!criterion || needsAnswer || criterion.mode === "any") return null;
          let target = "";
          if ("min" in criterion || "max" in criterion) {
            target = [criterion.min !== undefined && `من ${arabicNumber(criterion.min)}`, criterion.max !== undefined && `إلى ${arabicNumber(criterion.max)}`].filter(Boolean).join(' ');
            if (target) target += key === 'height' ? ' سم' : ' كجم';
          }
          if ("values" in criterion) target = criterion.values?.map(v => ({ ...maritalLabels, ...appearanceNames } as Record<string, string>)[v] ?? v).join("، ") ?? "";
          if ("target" in criterion) target = ({ tribal: "قبلي", non_tribal: "غير قبلي", same_tribe: "من نفس قبيلتي", none: "دون أبناء", any: "لا يهمني", never: "لا يدخّن", open_to_discussion: "منفتحة على النقاش", open_to_change: "منفتحة على التغيير إذا اقتنعت به" })[criterion.target ?? "any"];
          if ('exclude' in criterion && criterion.exclude) target='باستثناء: '+target;
          return <p key={key}>{label} · {criteriaModes.find(m => m.value === criterion.mode)?.label}{target && ` · ${target}`}</p>;
        })}
        {flexibleCriteria.length > 0 && <p><strong>لا يهمني</strong> · {flexibleCriteria.join('، ')}</p>}
        {unspecifiedCriteria.length > 0 && <p><strong>غير محدد</strong> · {unspecifiedCriteria.join('، ')}</p>}
      </ReviewGroup>}
      <ReviewGroup title={registration?"حياتك":"نبذتي وعملي"} edit={() => edit("story")} {...groupProps('story')}>
        {original ? <dl className="pe-review-list">
          {([['profession','مجال العمل'],['education','المؤهل التعليمي'],['bio','نبذة عنّي'],['lookingFor','ما أبحث عنه'],['valuesStatement','ما أقدّره'],['lifeTogether','الحياة التي أتخيلها'],['marriageIntent','نيّتي من التعارف']] as const).filter(([key])=>p[key]!==original[key]).map(([key,label])=><div key={key}><dt>{label}</dt><dd dir="auto">{p[key]||'أُزيلت الإجابة'}</dd></div>)}
          {JSON.stringify(p.interestIds)!==JSON.stringify(original.interestIds)&&<div><dt>اهتماماتي</dt><dd>{chosen.map(item=>item.label).join('، ')||'أُزيلت الاهتمامات'}</dd></div>}
        </dl> : <>
        <strong>{p.profession}</strong><p className="nf-review-bio" dir="auto">{p.bio}</p>
        {p.education && <p>الدراسة: {p.education}</p>}
        {p.marriageIntent && <p>نيّتي من التعارف: {p.marriageIntent}</p>}
        {p.lookingFor && <><strong>ما أبحث عنه</strong><p className="nf-review-bio" dir="auto">{p.lookingFor}</p></>}
        {p.valuesStatement && <><strong>ما أقدّره ولا أستغني عنه</strong><p className="nf-review-bio" dir="auto">{p.valuesStatement}</p></>}
        {p.lifeTogether && <><strong>الحياة التي أتخيلها</strong><p className="nf-review-bio" dir="auto">{p.lifeTogether}</p></>}</>}
      </ReviewGroup>
      {withCompatibility && <ReviewGroup title="التوافق" edit={() => edit("compatibility")} {...groupProps('compatibility')}>
        {registration && chosen.length > 0 && <ul className="nf-review-interests">{chosen.map(item => <li key={item.id}>{item.label}</li>)}</ul>}
        {priorities.length > 0 && <p>أولوياتي: {priorities.map(c => c.label).join("، ")}</p>}
        {requirements.length > 0 && <p>شروطي الأساسية: {requirements.map(d => d.title).join("، ")}</p>}
        {styles.length > 0 && <details className="nf-review-styles"><summary>إجاباتي الخاصة ({arabicNumber(styles.length)})</summary>
          <dl>{styles.map(item => <div key={item.key}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}</dl>
        </details>}
        {!chosen.length && !styles.length && !priorities.length && <p>لم تضف تفضيلات اختيارية.</p>}
      </ReviewGroup>}
      {withCompatibility && <ReviewGroup title={registration ? "ملامح شخصيتك" : "تقييم الشخصية الخاص"} edit={() => edit(registration ? "compatibility" : "personality")} {...groupProps('personality')}>
        <p>أجبت عن {arabicNumber(personalityQuestions.filter(q => p.personalityAnswers?.[q.id]).length)} من {arabicNumber(personalityQuestions.length)} سؤالًا.</p>
        <TraitProfile answers={p}/>
        {p.personalityVersion === 'personality-v2' && <details><summary>تفضيلاتي في شخصية الشريك</summary><dl>
          {partnerTraitQuestions.map(q => <div key={q.id}><dt>{q.label}</dt><dd>{q.options[partnerTraitRanges.findIndex(r => r.code === p.personalityAnswers?.[q.id])] ?? 'مرن'}</dd></div>)}
        </dl><button type="button" onClick={() => edit(registration ? 'criteria' : 'personality')}>تعديل تفضيلاتي</button></details>}
        <details className="nf-review-styles"><summary>مراجعة إجاباتي</summary><dl>{personalityQuestions.flatMap(q => { const answer = q.options.find(o => o.code === p.personalityAnswers?.[q.id]); return answer ? [<div key={q.id}><dt>{q.prompt}</dt><dd>{answer.label}</dd></div>] : []; })}</dl></details>
      </ReviewGroup>}
      {withCompatibility && !registration && <ReviewGroup title="بيننا · اختياري" edit={() => edit('beena')} {...groupProps('beena')}>
        {p.beena?.story?.text.trim() ? <><strong>إجابتي · {p.beena.story.share ? 'تظهر للأعضاء المؤهلين' : 'خاصة بي'}</strong><p>{beenaScenarios.find(s=>s.id===p.beena?.story?.scenarioId)?.prompt}</p><p dir="auto">{p.beena.story.text}</p></> : <p>لم تضف إجابة.</p>}
      </ReviewGroup>}
      <ReviewGroup title="تفضيلات التعارف" edit={() => edit("preferences")} {...groupProps('preferences')}>
        <p>العمر من {arabicNumber(Number(p.preferredMinAge))} إلى {arabicNumber(Number(p.preferredMaxAge))} عامًا</p>
        <p>إشراك الأهل: {p.familyPreference}</p>
        {p.gender === 'woman' && p.marriageBasics?.mahrRange && <p>المهر: {mahrRanges[p.marriageBasics.mahrRange]}</p>}
        <p className="nf-review-contact"><LockKeyhole size={13} aria-hidden="true" />وسيلة التواصل الخاصة <bdi dir="auto">{p.contact}</bdi></p>
      </ReviewGroup>
    </div>
  );
}

export function GuidedApplication({ initial, previouslyApproved, nextPublicProfileEditAt, nextCompatibilityEditAt, profileReviewPending=false, save, busy, back, onPrivacy, portraitSource, preview=false, exitPreview, startAt, supportField,
  includeCompatibility = true, draftRef, draftOwner = "", demo = false, familyRegistration = demo, registrationRecord = false, interviewAuth = null, accountAgreements = null, defaultContact }: Props) {
  const [lunaPhase, setLunaPhase] = useState<number | null>(null);
  const [interviewOpen, setInterviewOpen] = useState(Boolean(supportField && (startAt==='compatibility'||startAt==='personality') && (!initial||supportField==='قسم التوافق كاملًا'||supportField==='قسم الشخصية كاملًا')));
  const [fallbackAvailable, setFallbackAvailable] = useState(false);
  const [interviewNotes, setInterviewNotes] = useState<{ owner: string; writing: WritingNotes; plan: ReturnType<typeof privateNextStep> }>();
  const [aiComplete, setAiComplete] = useState(false);
  const [interviewApplied, setInterviewApplied] = useState(false);
  const [interviewRevision, setInterviewRevision] = useState(0);
  const confirmedProfileProposals = useRef<ProfileProposal[]>([]);
  const interviewVersion = useRef<{model?:string|null;promptVersion?:string|null;confirmedAt?:string|null}>({});
  const baseline = profileBaseline(initial);
  const deviceDraft = !demo && intakeVault.available(draftOwner);
  const accountDraft = deviceDraft && accountDraftsAvailable();
  const [draft, setDraft] = useState<ApplicationDraft>(() => {
    const saved = draftOwner && draftRef?.current?.owner === draftOwner && draftRef.current.baseline === baseline
      ? draftRef.current : initialDraft(draftOwner, initial);
    const requestedStep = startAt ?? saved.step;
    const step = !initial && requestedStep !== 'identity' && validateStep('identity', saved.answers, true, true, includeCompatibility)
      ? 'identity' : requestedStep;
    return prepareDraft({...saved, step: !initial && ["personality", "beena"].includes(step) ? "compatibility" : step, returnToReview: startAt ? Boolean(initial) : saved.returnToReview}, defaultContact, !initial && includeCompatibility);
  });
  const [assessmentPath, setAssessmentPath] = useState<'choice'|'questions'>(() =>
    dimensionsForVersion(draft.answers.assessmentVersion).some(d => d.options.some(o => o.code === draft.answers.surveyAnswers?.[d.id] || o.code === draft.answers.surveyAnswers?.[d.partnerId])) ? 'questions' : 'choice');
  const [reviewAllBeena, setReviewAllBeena] = useState(false);
  const [reviewAllPersonality, setReviewAllPersonality] = useState(false);
  const [personalityDirect, setPersonalityDirect] = useState(false);
  const current = useRef(draft);
  const entryAuthorized = !initial && currentRegistrationReceipt(accountAgreements);
  const [consents,setConsents]=useState<SignupConsents>(()=>({...emptyConsents(),...recordedAccountAgreements(initial?.signupConsents ?? accountAgreements),sensitiveProfile:entryAuthorized || (draft.permissions?.sensitiveProfile??initial?.signupConsents?.sensitiveProfile===true),sensitivePublication:restorePublicationConsent(draft.permissions, entryAuthorized ? accountAgreements : initial?.signupConsents),assessment:entryAuthorized || (draft.permissions?.assessment??initial?.signupConsents?.assessment===true),photo:(entryAuthorized && accountAgreements?.photo === true) || initial?.signupConsents?.photo===true}));
  const memberNotes = consents.assessment && interviewNotes?.owner === draftOwner ? interviewNotes : undefined;
  const consentRef = useRef(consents);
  consentRef.current = consents;
  const [saveProgress, setSaveProgress] = useState<'idle'|'pending'|'saving'|'saved'|'local'|'error'>('idle');
  const savedSnapshot = useRef('');
  const loadFailed = useRef(false);
  const [portraitChange,setPortraitChange]=useState<PortraitDraft|null|undefined>();
  const portraitChoice = useRef(portraitChange);
  portraitChoice.current = portraitChange;
  const resumedPortraitOwner = useRef<string | null>(null);
  const [portraitPolicy,setPortraitPolicy]=useState<PortraitRevealPolicy>();
  const [photoBusy,setPhotoBusy]=useState(false);
  const portraitUrl = portraitChange?.url;
  useEffect(() => () => { if (portraitUrl) URL.revokeObjectURL(portraitUrl); }, [portraitUrl]);
  const latestInitial = useRef(initial);
  latestInitial.current = initial;
  const touched = useRef(false);
  const lease = useRef(intakeVault.revision(draftOwner));
  const checkpointLease = useRef(pendingIntake.revision(draftOwner));
  const hasCheckpoint = !demo && pendingIntake.available(draftOwner);
  const checkpointFingerprint = useRef('');
  const [recoveryChoice, setRecoveryChoice] = useState<'device'|'account'>();
  const [chooseRecovery, setChooseRecovery] = useState(false);
  const retryRecovery = useRef(false);
  const mounted = useRef(true);
  const savingLater = useRef(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmPhotoDraftLoss,setConfirmPhotoDraftLoss]=useState(false);
  const photoDraftWarning=useRef<HTMLElement>(null);
  useEffect(()=>{if(confirmPhotoDraftLoss){photoDraftWarning.current?.focus();photoDraftWarning.current?.scrollIntoView({block:'center'});}},[confirmPhotoDraftLoss]);
  const [checkingDevice, setCheckingDevice] = useState(() =>
    deviceDraft && !(draftRef?.current?.owner === draftOwner && draftRef.current.baseline === baseline));
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  useEffect(() => {
    if (demo || preview || !portraitSource || checkingDevice || resumedPortraitOwner.current === draftOwner) return;
    resumedPortraitOwner.current = draftOwner;
    let active = true, finished = false;
    void resumeStagedPortrait().then(restored => {
      if (!restored) return;
      if (!active || portraitChoice.current !== undefined) { URL.revokeObjectURL(restored.url); return; }
      portraitChoice.current = restored;
      setPortraitChange(restored);
      setConsents(previous => ({ ...previous, photo: true }));
    }).catch(() => { /* The photo step remains available for retry or a fresh selection. */ }).finally(() => { finished = true; });
    return () => { active = false; if (!finished) resumedPortraitOwner.current = null; };
  }, [demo, preview, portraitSource, checkingDevice, draftOwner]);
  const [storageState, setStorageState] = useState<"restored" | "loadError" | "saveError" | null>(null);
  const [error, setError] = useState<Issue | null>(null);
  const [integrityAccepted, setIntegrityAccepted] = useState(false);
  const [recordAccepted, setRecordAccepted] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const basicSlides = useRef<SignupSlidesHandle>(null);
  const previousStep = useRef(draft.step);
  const direction = useRef<"next" | "back">("next");
  const editing = Boolean(initial);
  const requiresIntegrity = !editing || (!demo && !previouslyApproved);
  const registrationOrder: Chapter[] = ['identity','compatibility','details','criteria','preferences','story','avatar','readiness','review'];
  const steps = (editing ? chapters.filter(entry => entry.key !== 'readiness') : registrationOrder.map(key => chapters.find(entry => entry.key === key)!))
    .filter(entry => includeCompatibility || !['compatibility','criteria','personality','beena','readiness'].includes(entry.key));
  const idx = Math.max(0, steps.findIndex(entry => entry.key === draft.step));
  const chapter = steps[idx];
  const trackRegistration = !demo && !preview && !editing && Boolean(draftOwner);
  // A new application carries the agreement wherever the server can record it.
  const requiresRecord = registrationRecord && !editing && !preview;
  // Counters stay on the device and are sent only with the agreement.
  const signalOwner = trackRegistration ? draftOwner : undefined;
  useEffect(() => {
    if (trackRegistration && !checkingDevice) launchEvent('reached', chapter.key, draftOwner);
  }, [trackRegistration, checkingDevice, chapter.key, draftOwner]);
  useEffect(() => {
    if (trackRegistration && error) launchEvent('error', chapter.key, draftOwner);
  }, [trackRegistration, error, chapter.key, draftOwner]);
  const milestones = registrationMilestones.filter(milestone => milestone.chapters.some(key => steps.some(step => step.key === key)));
  const milestoneIdx = Math.max(0, milestones.findIndex(milestone => (milestone.chapters as readonly Chapter[]).includes(chapter.key)));
  const Icon = chapterIcons[chapter.key];
  const usesBasicSlides = !editing && ['identity','story','details'].includes(chapter.key);
  // Partner criteria also ask one question per screen; both share the step handle and header.
  const criteriaSteps = !editing && chapter.key === 'criteria' && consents.assessment;
  const usesSteps = usesBasicSlides || criteriaSteps;
  // Identity steps drive the header line; other chapters keep the stage meter.
  const [slideStep, setSlideStep] = useState<RegistrationStep & { chapter: Chapter }>();
  const identityStep = slideStep?.chapter === 'identity' ? slideStep : undefined;
  const p = initial ? {...draft.answers,gender:initial.gender,
    ...(initial.firstName ? {firstName:initial.firstName} : {}),
    ...(initial.lastName ? {lastName:initial.lastName} : {}),
    ...(initial.birthDate ? {birthDate:initial.birthDate,age:String(ageFromBirthday(initial.birthDate)??initial.age)} : {}),
    // The relation and its attestation were recorded at registration and cannot change in an edit.
    ...(initial.familyRelation ? {familyRelation:initial.familyRelation,familyAttestation:familyAttestationVersion} : {}),
  } : draft.answers;
  const dimensions = applicableDimensions(p.assessmentVersion,p.surveyAnswers,p.marriageBasics?.childrenCount,p.partnerCriteria?.children);
  const personalityQuestions = personalityQuestionsFor(p.personalityVersion);
  let reviewAnswers=consents.sensitiveProfile?p:withoutSensitive(p);
  if(!consents.assessment)reviewAnswers=withoutAssessment(reviewAnswers);
  if(reviewAnswers.gender==='woman'&&reviewAnswers.publicAvatar===undefined&&reviewAnswers.marriageBasics?.dressStyle&&reviewAnswers.marriageBasics?.skinTone&&!portraitChange&&!initial?.portrait)
    reviewAnswers={...reviewAnswers,publicAvatar:{style:reviewAnswers.marriageBasics.dressStyle,skinTone:reviewAnswers.marriageBasics.skinTone}};
  // Shown once, between the basics and the questions Wudayn matches on.
  const [journeyOpen, setJourneyOpen] = useState(false);
  const [editorHome, setEditorHome] = useState(() => Boolean(initial) && draft.step === 'identity' && !draft.returnToReview);
  const [storyPart,setStoryPart]=useState<StoryPart>();
  const originalAnswers=initialDraft(draftOwner,initial).answers;
  // A saved profile on an older questionnaire moves to the current one when its questions open:
  // answers to topics that still exist are kept, the rest are asked.
  const [assessmentMove, setAssessmentMove] = useState<{ kept: number; total: number }>();
  useEffect(() => {
    if (!editing || !includeCompatibility || (chapter.key !== 'compatibility' && chapter.key !== 'personality')) return;
    if (p.assessmentVersion === currentAssessmentVersion) return;
    const next = interviewDraftVersion(p, false);
    const topics = applicableDimensions(next.assessmentVersion, next.surveyAnswers, next.marriageBasics?.childrenCount, next.partnerCriteria?.children);
    setAssessmentMove({ kept: topics.filter(topic => next.surveyAnswers?.[topic.id]).length, total: topics.length });
    update({ assessmentVersion: next.assessmentVersion, personalityVersion: next.personalityVersion, surveyAnswers: next.surveyAnswers,
      hardRequirements: next.hardRequirements, personalityAnswers: next.personalityAnswers });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, includeCompatibility, chapter.key, p.assessmentVersion]);
  const matchingChanged=Boolean(initial && matchingEditChanged(originalAnswers,p,consents));
  const [clock,setClock]=useState(Date.now);
  const opensAt=nextCompatibilityEditAt ? Date.parse(nextCompatibilityEditAt) : 0;
  useEffect(()=>{
    const remaining=opensAt-Date.now();
    if(remaining<=0)return;
    const timer=window.setTimeout(()=>setClock(Date.now()),Math.min(remaining+1,2147483647));
    return ()=>window.clearTimeout(timer);
  },[clock,opensAt]);
  const editDate=nextCompatibilityEditAt && opensAt>Math.max(clock,Date.now()) ? matchingEditDate(nextCompatibilityEditAt) : null;
  const matchingNote=editDate ? 'تقدر تعتمد تغييرات التوافق من '+editDate+' بتوقيت السعودية.' : 'اجمع تغييرات التوافق في تحديث واحد. بعد اعتماده، تقدر تعدّلها مرة ثانية بعد ٣٠ يومًا.';
  const changedSections=new Set<Chapter>((Object.keys(chapterFields) as Chapter[]).filter(key=>chapterFields[key]!.some(field=>JSON.stringify(p[field])!==JSON.stringify(originalAnswers[field]))));
  if (p.marriageBasics?.mahrRange !== originalAnswers.marriageBasics?.mahrRange) changedSections.add('preferences');
  if(portraitChange!==undefined)changedSections.add('avatar');
  if(portraitPolicy!==undefined&&portraitPolicy!==(initial?.portrait?.revealPolicy??'never'))changedSections.add('avatar');
  if((['sensitiveProfile','sensitivePublication','assessment','photo'] as const).some(kind=>consents[kind] !== (initial?.signupConsents?.[kind] === true))
    || (['adult','terms','privacy'] as const).some(kind=>consents[kind] !== recordedAccountAgreements(initial?.signupConsents ?? accountAgreements)[kind]))changedSections.add('review');
  async function chooseConsent(kind:Exclude<keyof SignupConsents,'version'>,value:boolean){
    if(error?.field==='consent')setError(null);
    if(kind==='photo'&&!value&&portraitChoice.current?.staged){
      const staged=portraitChoice.current;
      setPhotoBusy(true);
      try { await discardStagedPortrait(staged); }
      catch { setError({field:'consent',text:'تعذّر إلغاء حفظ الصورة. حاول مجددًا لإزالتها.'});return false; }
      finally { setPhotoBusy(false); }
      if(portraitChoice.current!==staged)return false;
    }
    const next = {...consentRef.current,[kind]:value,...(kind==='sensitiveProfile'&&!value?{sensitivePublication:false}:{})};
    consentRef.current = next;
    touched.current = true;
    setConsents(next);
    commit({permissions:{...current.current.permissions,version:next.version,sensitiveProfile:next.sensitiveProfile,sensitivePublication:next.sensitivePublication,assessment:next.assessment,...(kind==='assessment'?{interview:value}: {})}});
    if(kind==='sensitiveProfile'&&!value)update(withoutSensitive(current.current.answers));
    if(kind==='assessment'&&!value){if(interviewAuth?.token)void interviewWritingDrafts.clear(interviewAuth.token).catch(()=>{});if(draftOwner || interviewAuth?.token)void assessmentReviewStore.clear(draftOwner || interviewAuth?.token || '').catch(()=>{});confirmedProfileProposals.current=[];interviewVersion.current={};setInterviewNotes(undefined);update(withoutAssessment(current.current.answers));setInterviewOpen(false);setInterviewApplied(false);setAssessmentPath('choice');setReviewAllBeena(false);setReviewAllPersonality(false);setPersonalityDirect(false);}
    if(kind==='photo'&&!value){setPortraitChange(null);setPortraitPolicy('never');}
    return true;
  }

  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    const recorded = recordedAccountAgreements(initial?.signupConsents ?? accountAgreements);
    setConsents(previous => ({ ...previous, adult: previous.adult || recorded.adult, terms: previous.terms || recorded.terms, privacy: previous.privacy || recorded.privacy }));
  }, [accountAgreements, initial?.signupConsents]);
  useEffect(() => {
    if (editing || checkingDevice || chooseRecovery || !interviewAuth || !consentRef.current.assessment) return;
    let active = true;
    void requestInterview(interviewAuth, { action: 'load' }).then(snapshot => {
      if (!active) return;
      setFallbackAvailable(snapshot.fallbackAvailable === true);
      if (draftOwner && consentRef.current.assessment) setInterviewNotes({ owner: draftOwner, writing: writingNotes(snapshot.document), plan: privateNextStep(snapshot.document) });
      confirmedProfileProposals.current = snapshot.document?.profileConfirmed ?? [];
      interviewVersion.current = snapshot.document ? { model:snapshot.document.model, promptVersion:snapshot.document.promptVersion, confirmedAt:snapshot.document.confirmedAt } : {};
      if (snapshot.document?.profileConfirmed?.length) setInterviewApplied(true);
      if (snapshot.document && !snapshot.document.pendingAnalysis) {
        const before = current.current;
        const legacyAges = !before.lunaFields && ['preferences','readiness','review'].includes(before.step);
        const restored = restoreLunaFields(before.answers,snapshot.document,consentRef.current.sensitiveProfile,before.lunaFields,legacyAges);
        if (JSON.stringify(before.answers) !== JSON.stringify(restored.answers) || JSON.stringify(before.lunaFields ?? {}) !== JSON.stringify(restored.fields)) {
          const untouchedSlides = !touched.current && ['details','story'].includes(before.step);
          update(restored.answers, restored.fields);
          if (untouchedSlides) setInterviewRevision(value => value + 1);
        }
      }
      const saved = current.current.answers;
      const session = snapshot.document;
      const versions = session && !editing ? interviewDraftVersion(saved,session.promptVersion !== 'wudayn-interview-5') : saved;
      const {answers, complete} = restoreAssessmentReceipt(versions, snapshot);
      if (JSON.stringify(answers) !== JSON.stringify(saved)) update(answers);
      setAiComplete(complete);
    }).catch(() => { /* The session itself offers a retry; a network error is not a bypass. */ });
    return () => { active = false; };
  }, [checkingDevice, chooseRecovery, consents.assessment, draftOwner, editing, interviewAuth?.token, interviewAuth?.testSession]);
  useEffect(() => {
    if (current.current.baseline !== baseline || current.current.owner !== draftOwner) {
      const fresh = prepareDraft(initialDraft(draftOwner, latestInitial.current), defaultContact, !latestInitial.current && includeCompatibility);
      current.current = fresh;
      touched.current = false;
      if (draftRef) draftRef.current = null;
      setStorageState(null);
      setDraft(fresh);
      confirmedProfileProposals.current=[];interviewVersion.current={};setInterviewNotes(undefined);
      setAssessmentPath('choice');setReviewAllBeena(false);setReviewAllPersonality(false);setPersonalityDirect(false);setInterviewApplied(false);setInterviewOpen(false);setInterviewRevision(value=>value+1);
    }
    if (!deviceDraft || touched.current || (draftRef?.current?.owner === draftOwner && draftRef.current.baseline === baseline)) {
      setCheckingDevice(false);
      return;
    }
    let active = true;
    loadFailed.current = false;
    setCheckingDevice(true);
    async function readDraft() {
      const local = hasCheckpoint ? await pendingIntake.load(draftOwner, baseline, checkpointLease.current) : null;
      let remote: ApplicationDraft | null;
      try { remote = await intakeVault.load(draftOwner, baseline, lease.current); }
      catch (cause) {
        if (!active) return null;
        if (!local) throw cause;
        retryRecovery.current = true;
        setChooseRecovery(false);
        return local;
      }
      if (!active) return null;
      retryRecovery.current = false;
      // Unsynced edits on this device are always the newest: continue with them and sync, without asking.
      setChooseRecovery(false);
      if (local && recoveryChoice === 'account') {
        await pendingIntake.acknowledge(local, checkpointLease.current);
        return remote;
      }
      if (local) touched.current = true;
      return local ?? remote;
    }
    void readDraft().then(restored => {
      if (!active || !restored || !intakeVault.current(draftOwner, lease.current)) return;
      if(startAt){restored.step=startAt;restored.returnToReview=Boolean(latestInitial.current);}
      restored=prepareDraft(restored,defaultContact,!latestInitial.current && includeCompatibility);
      if(!latestInitial.current && ['personality','beena'].includes(restored.step)) restored.step='compatibility';
      if (!includeCompatibility && ["compatibility", "criteria", "personality", "beena"].includes(restored.step)) restored.step = "preferences";
      if (!latestInitial.current && restored.step !== 'identity' && validateStep('identity', restored.answers, true, true, includeCompatibility)) restored.step='identity';

      current.current = restored;
      const permissions = restored.permissions;
      const recorded = latestInitial.current?.signupConsents;
      const choices = {
        ...consentRef.current,
        sensitiveProfile: entryAuthorized || (permissions?.sensitiveProfile ?? (recorded?.sensitiveProfile === true)),
        sensitivePublication: restorePublicationConsent(permissions, entryAuthorized ? accountAgreements : recorded),
        assessment: entryAuthorized || (permissions?.assessment ?? (recorded?.assessment === true)),
      };
      consentRef.current = choices;
      setConsents(choices);
      if (draftRef) draftRef.current = restored;
      setDraft(restored);
      if(dimensionsForVersion(restored.answers.assessmentVersion).some(d => d.options.some(o => o.code === restored.answers.surveyAnswers?.[d.id] || o.code === restored.answers.surveyAnswers?.[d.partnerId])))setAssessmentPath('questions');
      setEditorHome(false);
      if (!demo && !preview && !latestInitial.current) launchEvent('resumed', restored.step, draftOwner);
      setStorageState("restored");
    }).catch(() => { if (active && !touched.current) { loadFailed.current = true; setStorageState("loadError"); } })
      .finally(() => { if (active) setCheckingDevice(false); });
    return () => { active = false; };
  }, [baseline, defaultContact, deviceDraft, draftOwner, draftRef, hasCheckpoint, includeCompatibility, recoveryChoice, restoreAttempt, startAt]);
  function privateSnapshot():ApplicationDraft {
    const choices=consentRef.current;
    let answers=choices.sensitiveProfile?current.current.answers:withoutSensitive(current.current.answers);
    if(!choices.assessment)answers=withoutAssessment(answers);
    return {...current.current,answers,consent:false,permissions:{...current.current.permissions,version:choices.version,sensitiveProfile:choices.sensitiveProfile,sensitivePublication:choices.sensitivePublication,assessment:choices.assessment}};
  }
  async function saveProgressNow() {
    if (!deviceDraft || !touched.current || checkingDevice || chooseRecovery || retryRecovery.current || loadFailed.current || busy || savingLater.current) return;
    const snapshot=privateSnapshot(), fingerprint=JSON.stringify(snapshot);
    if (fingerprint===savedSnapshot.current) { setSaveProgress('saved');return; }
    setSaveProgress('saving');
    try {
      const saved=await intakeVault.save(snapshot,lease.current);
      if(saved && hasCheckpoint) await pendingIntake.acknowledge(snapshot,checkpointLease.current);
      if(saved&&mounted.current){savedSnapshot.current=fingerprint;setSaveProgress(JSON.stringify(privateSnapshot())===fingerprint?'saved':'pending');}
    } catch {
      const protectedCopy = checkpointFingerprint.current === fingerprint;
      if (protectedCopy) retryRecovery.current = true;
      if (mounted.current) setSaveProgress(protectedCopy ? 'local' : 'error');
    }
  }
  useEffect(()=>{
    if(!deviceDraft||!touched.current||checkingDevice||busy||loadFailed.current)return;
    if(chooseRecovery)return;
    if(hasCheckpoint) {
      const snapshot=privateSnapshot(), fingerprint=JSON.stringify(snapshot);
      void pendingIntake.save(snapshot,checkpointLease.current).then(saved=>{
        if(saved && mounted.current) {
          checkpointFingerprint.current=fingerprint;
          if (retryRecovery.current || !navigator.onLine) setSaveProgress('local');
        }
      }).catch(()=>{ /* The account save still runs if Keychain is locked. */ });
    }
    setSaveProgress('pending');
    const timer=window.setTimeout(()=>void saveProgressNow(),600);
    return()=>window.clearTimeout(timer);
  },[draft,consents,deviceDraft,hasCheckpoint,chooseRecovery,checkingDevice,busy]);
  // Answers saved on this device go to the account on their own as soon as the connection is back.
  useEffect(()=>{
    if(saveProgress!=='local')return;
    const retry=()=>reconnect();
    window.addEventListener('online',retry);
    const timer=window.setTimeout(retry,15000);
    return()=>{window.removeEventListener('online',retry);window.clearTimeout(timer);};
  },[saveProgress]);
  function reconnect() {
    if (retryRecovery.current) {
      // Reconcile with the account copy before replaying offline edits.
      touched.current = false;
      if (draftRef) draftRef.current = null;
      setRecoveryChoice(undefined);
      setRestoreAttempt(value => value + 1);
    } else void saveProgressNow();
  }
  useEffect(()=>{
    if(!deviceDraft)return;
    const flush=()=>{if(document.visibilityState==='hidden')void saveProgressNow();};
    const warn=(event:BeforeUnloadEvent)=>{
      if(touched.current&&JSON.stringify(privateSnapshot())!==savedSnapshot.current){event.preventDefault();event.returnValue='';}
    };
    window.addEventListener('online',reconnect);
    document.addEventListener('visibilitychange',flush);window.addEventListener('beforeunload',warn);
    return()=>{window.removeEventListener('online',reconnect);document.removeEventListener('visibilitychange',flush);window.removeEventListener('beforeunload',warn);};
  },[deviceDraft,checkingDevice,chooseRecovery,hasCheckpoint,busy]);
  useLayoutEffect(() => {
    if (editorHome) return;
    previousStep.current = draft.step;
    const visibleHeading = form.current?.querySelector<HTMLElement>('.wd-slide-heading h1') ?? heading.current;
    focusAfterFrame(visibleHeading);
    const content = form.current?.querySelector<HTMLElement>('[data-nf-intake-scroll]');
    const scroller = content ?? visibleHeading?.closest<HTMLElement>('[data-nf-keyboard-form]');
    if (scroller) scroller.scrollTo({ top: 0, behavior: 'instant' });
    if (!content) window.scrollTo(0, 0);
  }, [draft.step, editorHome]);
  useLayoutEffect(() => {
    if (!error) return;
    const target = error.criterion
      ? form.current?.querySelector<HTMLElement>(`[data-criterion="${error.criterion}"]`)
      : form.current?.querySelector<HTMLElement>('[data-field="' + error.field + '"]');
    for (let parent = target?.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
    if (target) target.focus();
    else form.current?.querySelector('[data-nf-intake-scroll] #nf-intake-error')?.scrollIntoView({ block: 'nearest' });
  }, [error, chapter.key]);
  useLayoutEffect(()=>{
    if(!supportField || chapter.key!==startAt || checkingDevice || editorHome)return;
    const norm=(value:string)=>value.trim().replace(/\s+/g,' ');
    const fields=Array.from(form.current?.querySelectorAll<HTMLElement>('[data-field],label,legend')??[]);
    const match=fields.find(el=>el.dataset.field===supportField || norm(el.textContent??'')===norm(supportField));
    if(!match)return;
    for(let parent=match.parentElement;parent;parent=parent.parentElement)if(parent instanceof HTMLDetailsElement)parent.open=true;
    match.scrollIntoView({block:'center',behavior:'instant'});
  },[supportField,startAt,chapter.key,checkingDevice,editorHome]);
  function commit(update: Partial<ApplicationDraft>) {
    touched.current = true;
    setStorageState(null);
    const next = { ...current.current, ...update };
    current.current = next;
    if (draftRef && draftOwner) draftRef.current = next;
    setDraft(next);
  }
  // Asked once: what the member already said fills its twin question.
  // · The partner's shared-language rule follows «إذا اختلفت لغتكما، وش يناسبك؟».
  // · How they want the first meeting comes from what they told Luna about the next step (applied when Luna finishes).
  const derivedLanguage = sharedLanguageModeFor(p.marriageBasics?.languageOpenness);
  useEffect(() => {
    const criteria = current.current.answers.partnerCriteria;
    if (derivedLanguage && criteria?.sharedLanguage?.mode !== derivedLanguage) update({ partnerCriteria: { ...criteria, sharedLanguage: { mode: derivedLanguage } } });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [derivedLanguage, p.partnerCriteria?.sharedLanguage?.mode]);
  function update(values: Partial<Answers>, confirmedFields?: LunaDraftFields) {
    if (error && error.field in values) setError(null);
    const previous = current.current.answers;
    if (previous.birthDate && values.birthDate !== undefined && values.birthDate !== previous.birthDate) noteIdentityEdit(signalOwner, 'age');
    if (previous.marriageBasics?.maritalStatus && values.marriageBasics && values.marriageBasics.maritalStatus !== previous.marriageBasics.maritalStatus) noteIdentityEdit(signalOwner, 'status');
    const answers = applicableFamilyAnswers({ ...previous, ...values });
    const next = !editing && includeCompatibility ? withSignupPreferredLanguage(answers) : answers;
    if (next.membershipReadiness && (previous.familyPreference !== next.familyPreference ||
      previous.surveyAnswers?.marriage_timeline !== next.surveyAnswers?.marriage_timeline)) {
      next.membershipReadiness = { ...next.membershipReadiness, clarifications: {} };
    }
    const lunaFields = consentRef.current.assessment
      ? confirmedFields ?? manualLunaFields(previous,next,current.current.lunaFields) : undefined;
    commit({ answers: next, consent: false, lunaFields });
  }
  function saveAssessmentChoices(choices: Record<string, string[]>, source: 'interview' | 'manual' = 'interview') {
    update(applyAssessmentDraftChoices(current.current.answers, choices, source));
  }

  function applyCapturedProfile(proposals: ProfileProposal[], document: InterviewDocument) {
    confirmedProfileProposals.current=document.profileConfirmed ?? proposals;
    interviewVersion.current={model:document.model,promptVersion:document.promptVersion,confirmedAt:document.confirmedAt};
    const before = current.current;
    const patch = applyProfileProposals(before.answers, proposals, consentRef.current.sensitiveProfile);
    update(patch, markLunaFields({...before.answers,...patch},proposals,before.lunaFields));
    void saveProgressNow();
  }
  function retractCapturedProfile(proposals: ProfileProposal[], document: InterviewDocument) {
    const before = current.current;
    const next = retractLunaFields(before.answers, proposals,before.lunaFields);
    confirmedProfileProposals.current = document.profileConfirmed ?? [];
    if (next.answers !== before.answers) {
      update(next.answers,next.fields);
      void saveProgressNow();
    }
  }

  async function selectGender(gender: Profile["gender"]) {
    if (gender === p.gender || photoBusy || !await chooseConsent('photo',false)) return;
    const marriageBasics = { ...p.marriageBasics }, partnerCriteria = { ...p.partnerCriteria };
    if (gender === "man") { delete marriageBasics.mahrRange; delete marriageBasics.dressStyle; delete marriageBasics.dressFlexibility; }
    else { delete partnerCriteria.dressStyle; delete partnerCriteria.dressFlexibility; }
    update({ gender, marriageBasics, partnerCriteria, ...(gender === "man" ? { publicAvatar: null } : {}) });
  }
  function move(step: Chapter, returnToReview = false, part?:StoryPart) {
    const dir = steps.findIndex(entry => entry.key === step) < idx ? "back" : "next";
    const apply = () => {
      setStoryPart(part);
      if (step !== 'review') setIntegrityAccepted(false);
      setEditorHome(false);
      direction.current = dir;
      setError(null);
      commit({ step, returnToReview });
    };
    // Registration chapters push like the steps inside them; editing keeps its quiet reveal.
    const start = !editing && step !== chapter.key && !prefersReducedMotion() ? viewTransitionStarter() : null;
    if (start) {
      const root = document.documentElement;
      root.dataset.wdNav = dir;
      const transition = start(() => flushSync(apply));
      void transition.finished.catch(() => undefined).finally(() => { if (root.dataset.wdNav === dir) delete root.dataset.wdNav; });
    } else apply();
    if (step !== chapter.key) feedback('selection');
  }
  function goBack() {
    if (chooseRecovery) { back(); return; }
    if (usesSteps && basicSlides.current?.back()) return;
    if (editorHome) { void leaveForLater(); return; }
    if (draft.returnToReview) { move("review"); return; }
    if (editing) { setEditorHome(true); window.scrollTo(0, 0); return; }
    if (idx > 0) { move(steps[idx - 1].key); return; }
    void leaveForLater();
  }
  async function leaveForLater(photoLossAcknowledged=false) {
    if (busy || photoBusy || savingLater.current || (checkingDevice && !touched.current)) return;
    if (chooseRecovery) { back(); return; }
    if (!photoLossAcknowledged && ((portraitChange!==undefined&&!portraitChange?.staged) || (portraitPolicy!==undefined&&portraitPolicy!==portraitChange?.revealPolicy))) { setConfirmPhotoDraftLoss(true); return; }
    if (storageState === "loadError" && !touched.current) { back(); return; }
    const snapshot = privateSnapshot();
    commit(snapshot);
    if (!deviceDraft) { back(); return; }
    savingLater.current = true;
    setLeaving(true);
    try {
      const localSaved = hasCheckpoint && await pendingIntake.save(snapshot,checkpointLease.current).catch(()=>false);
      try {
        if(retryRecovery.current) { if(localSaved){back();return;} throw Error(); }
        if (!await intakeVault.save(snapshot, lease.current)) return;
        if (localSaved) await pendingIntake.acknowledge(snapshot,checkpointLease.current);
      } catch (cause) { if (!localSaved) throw cause; }
      if (mounted.current) back();
    } catch {
      if (mounted.current) setStorageState("saveError");
    } finally {
      savingLater.current = false;
      if (mounted.current) setLeaving(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (busy||photoBusy) return;
    // «متابعة» tapped right after an answer: one step, never two. A pending auto-advance yields to the tap,
    // and a tap landing just after an auto-advance (meant for the screen that already left) is ignored.
    const tapped = Boolean((event.nativeEvent as SubmitEvent).submitter);
    if (tapped && advanceTimer.current !== undefined) { window.clearTimeout(advanceTimer.current); advanceTimer.current = undefined; }
    else if (tapped && performance.now() - autoAdvancedAt.current < 650) return;
    if (usesSteps && basicSlides.current?.advance()) return;
    if(initial && !initial.birthDate && p.birthDate && (chapter.key==='identity'||chapter.key==='review') && ageFromBirthday(p.birthDate)!==initial.age) {
      if(chapter.key==='review')move('identity',true);
      setError({field:'birthDate',text:'تاريخ الميلاد يجب أن يطابق عمرك المسجّل. لتصحيح العمر، تواصل مع الدعم.'});return;
    }
    if(chapter.key==='review' && matchingChanged && opensAt>Date.now()){
      setError({field:'surveyAnswers',text:matchingNote});return;
    }
    const agreed=consents.adult&&consents.terms&&consents.privacy;
    if(!editing&&includeCompatibility&&['details','review'].includes(chapter.key)&&(!consents.sensitiveProfile||(!entryAuthorized && !consents.sensitivePublication))){
      if(chapter.key!=='details')move('details',true);
      setError({field:'consent',text:'راجع ووافق على معالجة التفاصيل الحساسة وعرضها لإكمال التسجيل.'});return;
    }
    const readiness = p.membershipReadiness ?? {};
    const conflicts = readinessConflicts(readiness, p.familyPreference, p.surveyAnswers?.marriage_timeline);
    if (!editing && includeCompatibility && ['readiness','review'].includes(chapter.key) && !readinessComplete(readiness, conflicts)) {
      if (chapter.key !== 'readiness') move('readiness', true);
      setError({ field:'membershipReadiness', text:'أجب عن الموقفين وراجع أي توضيح، ثم وافق على اتفاق العضوية.' });
      return;
    }
    if(!editing && includeCompatibility && ['compatibility','criteria','review'].includes(chapter.key)) {
      if(!consents.assessment){setError({field:'consent',text:'جلسة التوافق جزء أساسي من إعداد الملف. راجع موافقة التحليل لنبدأ.'});if(chapter.key!=='compatibility')move('compatibility');return;}
      // On Luna's own chapter the main action simply opens the session.
      if(!demo&&!preview&&!aiComplete&&!fallbackAvailable&&chapter.key==='compatibility'&&interviewAuth){setInterviewOpen(true);return;}
      if(!demo&&!preview&&!aiComplete&&!fallbackAvailable){if(chapter.key!=='compatibility')move('compatibility');setError({field:'surveyAnswers',text:'أكمل جلسة التوافق واعتمد ملخصك أولًا.'});setInterviewOpen(true);return;}
    }
    const issue = validateStep(chapter.key, chapter.key==='review'?reviewAnswers:p, agreed, !editing, !editing&&includeCompatibility, !editing&&consents.sensitiveProfile);
    if (issue) {
      if (editing && chapter.key==='story' && storyPart) setStoryPart(['profession','education'].includes(issue.field)?'work':'bio');
      setError(issue);
      return;
    }
    if (["avatar","review"].includes(chapter.key) && p.gender === "man" && !editing && !portraitChange && !initial?.portrait) { move("avatar",true);setError({field:"portrait",text:"أضف صورة واضحة لك للمتابعة."});return; }
    if (["avatar","review"].includes(chapter.key) && !demo && !preview && portraitChange) {
      const allowed = p.gender === 'man' ? ['verified','moderation','approved'] : ['ready','verified','moderation','approved'];
      if (!portraitChange.staged || !allowed.includes(portraitChange.staged.status)) { move('avatar',true); setError({field:'portrait',text:'أكمل التحقق من الصورة، أو أرسلها للمراجعة قبل المتابعة.'}); return; }
    }
    if (chapter.key === "review") {
      for (const entry of steps) {
        const sectionIssue = entry.key !== 'review' ? validateStep(entry.key, reviewAnswers, agreed, !editing, !editing&&includeCompatibility, !editing&&consents.sensitiveProfile) : null;
        if (sectionIssue) {
          move(entry.key, true);
          setError(sectionIssue);
          return;
        }
      }
      if(portraitChange&&!consents.photo){move('avatar',true);setError({field:'consent',text:'راجعي موافقة عرض الصورة، أو أزيليها للمتابعة.'});return;}
      if(portraitChange&&portraitPolicy!==undefined&&portraitChange.revealPolicy!==portraitPolicy){move('avatar',true);setError({field:'portrait',text:'لم يكتمل تجهيز إعداد الصورة الجديد. أعيدي اختيار الصورة قبل الحفظ.'});return;}
      if(portraitPolicy&&portraitPolicy!=='never'&&!consents.photo){move('avatar',true);setError({field:'consent',text:'راجعي موافقة استخدام الصورة قبل تفعيل كشفها.'});return;}
      if (requiresIntegrity && !integrityAccepted) {
        setError({field: 'applicationIntegrity', text: 'راجع إقرار صدق الإجابات ووافق عليه قبل إرسال طلبك.'});
        return;
      }
      if (requiresRecord && !recordAccepted) {
        setError({field: 'registrationRecord', text: registrationRecordAgreement.missing});
        return;
      }
      const profile=applyConsentChoices(toProfile(reviewAnswers),consents);
      save(profile, portraitChange, portraitPolicy, buildProfileAnswerProvenance(profile, confirmedProfileProposals.current, interviewVersion.current),
        !editing && includeCompatibility ? readiness : undefined, requiresIntegrity && integrityAccepted ? APPLICATION_INTEGRITY_VERSION : undefined,
        requiresRecord && recordAccepted && !demo ? { agreement: REGISTRATION_RECORD_VERSION, signals: registrationSignals(signalOwner) } : undefined);
    } else if (editing && !draft.returnToReview) {
      setEditorHome(true); window.scrollTo(0, 0);
    } else {
      const next = steps[idx + 1].key;
      const storyComplete = !editing && includeCompatibility && next === 'story' && !validateStep('story',p,agreed,true,true);
      if (trackRegistration) {
        launchEvent('completed', chapter.key, draftOwner);
        if (storyComplete) launchEvent('completed', 'story', draftOwner);
      }
      if (!editing && !draft.returnToReview && chapter.key === 'identity' && next === 'compatibility' && includeCompatibility) {
        setJourneyOpen(true);
        return;
      }
      move(draft.returnToReview ? "review" : storyComplete ? 'avatar' : next);
    }
  }
  function field(key: Issue['field']) {
    return { "data-field": key, "aria-invalid": error?.field === key || undefined, "aria-describedby": error?.field === key ? "nf-intake-error" : undefined };
  }
  const journeyStages: JourneyStage[] = (() => {
    const minutes = (questions: number, seconds: number) => Math.max(1, Math.ceil(questions * seconds / 60));
    const assessment = dimensions.reduce((sum, topic) => sum + practicalAnswerKeys(topic, p.assessmentVersion).length, 0) + personalityQuestions.length;
    const criteria = Object.keys(criterionLabels).filter(key => p.gender === 'man' || !['dressStyle', 'dressFlexibility'].includes(key)).length + 4;
    return [
      { key: 'assessment', label: 'جلسة التوافق', note: 'حوار مع لونا وأسئلة سريعة عن حياتك وشخصيتك', minutes: minutes(assessment, 8) },
      { key: 'details', label: 'تفاصيلك', note: 'الطول، اللغات، وتفاصيل الزواج', minutes: minutes(signupSlideCount('details'), 10) },
      { key: 'criteria', label: 'معايير الشريك', note: 'اللي يهمّك في شريك حياتك', minutes: minutes(criteria, 8) },
      { key: 'profile', label: 'ملفك وصورتك', note: 'نبذة بكلماتك وصورة ملفك', minutes: 3 },
      { key: 'review', label: 'المراجعة', note: 'نظرة أخيرة قبل الإرسال', minutes: 2 },
    ];
  })();
  const assessmentStep = !editing && consents.assessment && ['compatibility','personality','beena'].includes(chapter.key);
  const compatibilityComplete = dimensions.every(topic => practicalAnswerKeys(topic, p.assessmentVersion)
    .every(key => topic.options.some(option => option.code === p.surveyAnswers?.[key])));
  const savedPersonalityCount = personalityQuestions.filter(q=>q.options.some(o=>o.code===p.personalityAnswers?.[q.id])).length;
  useEffect(()=>{
    if (!trackRegistration || checkingDevice || chapter.key!=='compatibility') return;
    if (savedPersonalityCount>0 || (assessmentPath==='questions'&&compatibilityComplete)) launchEvent('reached','personality',draftOwner);
    if (personalityQuestions.length && savedPersonalityCount===personalityQuestions.length) launchEvent('completed','personality',draftOwner);
  },[trackRegistration,checkingDevice,chapter.key,assessmentPath,compatibilityComplete,savedPersonalityCount,personalityQuestions.length,draftOwner]);
  const assessmentApproved = aiComplete && compatibilityComplete && savedPersonalityCount === personalityQuestions.length;
  const showManualAssessment = !editing && chapter.key === 'compatibility' && consents.assessment && !assessmentApproved &&
    (demo || preview || (fallbackAvailable && assessmentPath === 'questions'));
  const formBlocked = busy || leaving || photoBusy || checkingDevice || chooseRecovery || storageState === 'loadError';
  // Registration carries the member forward: a single-choice answer that completes its screen moves on by
  // itself, and a horizontal swipe does exactly what «متابعة» or «رجوع» does (same checks, same transitions).
  const slideNow = useRef(slideStep); slideNow.current = slideStep;
  const advanceTimer = useRef<number | undefined>(undefined);
  const autoAdvancedAt = useRef(-Infinity);
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null);
  useEffect(() => () => window.clearTimeout(advanceTimer.current), []);
  const guided = !editing && !editorHome && usesSteps && chapter.key !== 'review';
  /** Choices that open more choices, allow several answers, or lead to an upload never advance on their own. */
  const holdsScreen = '.nf-choice-shortcuts, .nf-tone-choices[aria-label="درجات البشرة المقبولة"], .nf-language-chips, .nf-criterion-checks, .nf-photo-mode, .compat-perspective, [data-no-advance]';
  function answerTapped(event: ReactMouseEvent) {
    if (!guided) return;
    const control = (event.target as HTMLElement).closest<HTMLElement>('button[aria-pressed], [role=radio]');
    const scope = control?.closest<HTMLElement>('.wd-slide-content');
    if (!control || !scope || control.closest(holdsScreen)) return;
    const at = slideNow.current;
    window.clearTimeout(advanceTimer.current);
    advanceTimer.current = window.setTimeout(() => {
      advanceTimer.current = undefined;
      const now = slideNow.current;
      if (!at || !now || now.chapter !== at.chapter || now.index !== at.index || !now.ready) return;
      if (!control.isConnected || (control.getAttribute('aria-pressed') ?? control.getAttribute('aria-checked')) !== 'true') return;
      const shown = (node: Element) => (node as HTMLElement).offsetParent !== null;
      const questions = [...scope.querySelectorAll('[role=group], [role=radiogroup]')].filter(group => shown(group) && group.querySelector('button[aria-pressed], [role=radio]'));
      const typing = [...scope.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]), select, textarea')].some(shown);
      if (questions.length !== 1 || typing || document.querySelector('dialog[open]')) return;
      autoAdvancedAt.current = performance.now();
      form.current?.requestSubmit();
    }, 420);
  }
  function swipeStart(event: ReactTouchEvent) {
    swipe.current = null;
    if (!guided || event.touches.length !== 1) return;
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select, [contenteditable], dialog, [role=dialog], [data-no-swipe]')) return;
    for (let node: HTMLElement | null = target; node && node !== event.currentTarget; node = node.parentElement)
      if (node.scrollWidth > node.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(node).overflowX)) return;
    const touch = event.touches[0];
    swipe.current = { x: touch.clientX, y: touch.clientY, t: performance.now() };
  }
  function swipeEnd(event: ReactTouchEvent) {
    const start = swipe.current; swipe.current = null;
    if (!start || formBlocked) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - start.x, dy = touch.clientY - start.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.7 || performance.now() - start.t > 700) return;
    window.clearTimeout(advanceTimer.current);
    // Right to left: the next screen sits to the left, so a rightward swipe moves on and a leftward one goes back.
    if (dx > 0) form.current?.requestSubmit();
    else if (idx > 0 || (slideNow.current?.index ?? 0) > 0) goBack();
  }
  // In registration Luna's chapter is the conversation itself: it opens as soon as the step does.
  const lunaChapter = !editing && chapter.key === 'compatibility' && Boolean(interviewAuth) && !demo && !preview;
  const lunaOpened = useRef(false);
  useEffect(() => {
    if (!lunaChapter) { lunaOpened.current = false; return; }
    if (lunaOpened.current || assessmentApproved || showManualAssessment || checkingDevice || chooseRecovery) return;
    lunaOpened.current = true;
    setInterviewOpen(true);
  }, [lunaChapter, assessmentApproved, showManualAssessment, checkingDevice, chooseRecovery]);
  const manualChoices = showManualAssessment ? Object.fromEntries(assessmentContextFromAnswers(p,'manual').map(({id, values}) => [id, values])) : {};
  const choosingAssessment = !editing && chapter.key==='compatibility' && !aiComplete && !(fallbackAvailable && assessmentPath==='questions') && !demo && !preview;
  const submitLabel = usesSteps ? "متابعة" : chapter.key === "review" ? (busy ? "جارٍ الحفظ…" : editing ? (matchingChanged ? "اعتماد تعديلات التوافق" : "حفظ التعديلات") : preview || demo ? "إكمال الملف" : initial ? "إرسال التعديلات" : "إرسال طلب العضوية") :
    draft.returnToReview ? "العودة للمراجعة" : editing ? "تم" : choosingAssessment ? (interviewAuth ? 'ابدأ الحوار مع لونا' : 'إكمال جلسة التوافق') : steps[idx + 1]?.key === "review" ? "شاهد ملفك" : assessmentStep ? `متابعة إلى ${steps[idx + 1]?.label}` : "متابعة";
  const draftNotices = <>
    {storageState === "loadError" && <div className="nf-intake-error" role="alert">تعذّرت قراءة إجاباتك المحفوظة. <button type="button" className="nf-intake-policy" onClick={() => { touched.current=false;setStorageState(null); setRestoreAttempt(n => n + 1); }}>حاول مجددًا</button></div>}
    {storageState === "saveError" && <p className="nf-intake-error" role="alert">تعذّر حفظ إجاباتك. تأكد من اتصالك، ثم اضغط «رجوع» مرة ثانية.</p>}
  </>;
  const validationNotice = error && !(chapter.key === "criteria" && error.criterion) &&
    <p role="alert" id="nf-intake-error" className="nf-intake-error">{error.text}</p>;
  const draftDetails = <div className="nf-intake-action-meta">
    {/* Saving is automatic and silent; only a failure is shown. Screen readers still hear «تم الحفظ». */}
    {deviceDraft && !checkingDevice && saveProgress === 'error' && <p className="nf-intake-save-status" role="status" data-state={saveProgress}>
      تعذّر حفظ إجاباتك. <button type="button" className="nf-intake-policy" onClick={() => void saveProgressNow()}>إعادة المحاولة</button>
    </p>}
    {deviceDraft && !checkingDevice && saveProgress !== 'error' && saveProgress !== 'idle' && <p className="nf-intake-save-status mi-sr-only" role="status" data-state={saveProgress}>{saveProgress === 'saved' ? 'تم الحفظ' : ''}</p>}
  </div>;
  const photoWarning = confirmPhotoDraftLoss && <section ref={photoDraftWarning} tabIndex={-1} role="alertdialog" aria-modal="false" aria-labelledby="photo-draft-warning" className="nf-intake-photo-warning"><h2 id="photo-draft-warning">حفظ الإجابات دون تعديل الصورة؟</h2><p>تعديل الصورة ما انحفظ. تقدر ترجع وتكمّله، أو تحفظ إجاباتك وتعدّل الصورة بعدين. صورتك المحفوظة تبقى مثل ما هي.</p><button type="button" className="f-secondary" onClick={()=>setConfirmPhotoDraftLoss(false)}>العودة إلى الملف</button><button type="button" className="f-primary" disabled={leaving} onClick={()=>{setConfirmPhotoDraftLoss(false);void leaveForLater(true);}}>حفظ الإجابات والمتابعة لاحقًا</button></section>;
  const identityNavigation = !editing && usesBasicSlides && chapter.key === 'identity';
  // Registration shares one header: back, the stage bar with its caption, and help, Luna's chapter included.
  const stepNavigation = !editing && !editorHome;
  const headerStep: RegistrationStep = usesSteps
    ? (slideStep?.chapter === chapter.key ? slideStep : { index: 0, total: usesBasicSlides ? signupSlideCount(chapter.key, isFamilyManaged(p)) : 1 })
    : { index: 0, total: 1 };
  const pushesChapters = !editing && viewTransitionStarter() !== null;
  // Past the identity steps the questions keep their wording; this line says whose answers they are.
  const familyAbout = !editing && isFamilyManaged(p) && p.familyRelation ? familyVoice(p.gender) : null;
  const familyLine = familyAbout && <p className="wd-family-context" role="note"><UsersRound size={14} aria-hidden="true"/>
    <span>تجيب عن <bdi>{p.firstName?.trim() || p.displayName.trim() || familyAbout.fallbackName}</bdi></span><small>· {familyAbout.answeringHint}</small></p>;
  return (
    <main className={`nf-intake${editing ? '' : ' nf-intake--new'}`} dir="rtl" data-editing={editing||undefined} data-basic-slides={usesSteps||undefined} data-preview={preview||undefined} data-assessment={assessmentStep||undefined} data-chapter={editorHome ? 'studio' : chapter.key} data-step-ready={identityNavigation ? Boolean(identityStep?.ready) : undefined}>
      <header className="nf-intake-header">
        <button className="f-icon" type="button" data-nf-back onClick={goBack} disabled={busy || leaving || photoBusy} aria-label={editing&&editorHome?'العودة إلى الإعدادات':'رجوع'}><ArrowRight size={19} aria-hidden="true" />{editing&&<span>{editorHome?'الإعدادات':'رجوع'}</span>}</button>
        {stepNavigation ? <RegistrationProgress stages={milestones} index={milestoneIdx} step={headerStep}/> : editing ? (editorHome ? <h1 className="pe-nav-title">تعديل الملف</h1> : <strong className="pe-nav-title">تعديل الملف</strong>) : <div className="nf-intake-brand"><Brand /></div>}
        <div className="nf-intake-header-actions">{exitPreview && <button type="button" className="f-icon" onClick={exitPreview} aria-label="العودة للبداية"><X size={19} aria-hidden="true"/></button>}</div>
      </header>
      <div className="nf-intake-main">
       {editing && draftNotices}
       {editorHome ? <ProfileStudio matchingNote={matchingNote} answers={p} photoUrl={portraitChange===null?null:portraitChange?.url} portraitSource={portraitSource} withCompatibility={includeCompatibility} busy={formBlocked} changed={changedSections} open={(step,part) => move(step,false,part)} review={() => move('review')}/> : <>
        <form className="nf-intake-form" onSubmit={submit} ref={form} noValidate onPasteCapture={event => { if (event.target instanceof HTMLTextAreaElement) notePaste(signalOwner, event.clipboardData.getData('text').length); }} onClick={answerTapped} onTouchStart={swipeStart} onTouchEnd={swipeEnd}>
          <div className="nf-intake-content" data-nf-intake-scroll={!editing || undefined}>
          {!editing && <>
            {chapter.key !== 'identity' && familyLine}
            {draftNotices}
            {!stepNavigation && <RegistrationProgress key={chapter.key} stages={milestones} index={milestoneIdx}/>}
            {validationNotice}
          </>}
          <MotionReveal className="nf-intake-stage" key={chapter.key} active={editing || !usesBasicSlides} axis="x" distance={pushesChapters ? 0 : (direction.current === 'back' ? 1 : -1) * (editing ? 8 : 14)} duration={pushesChapters ? 1 : editing ? 240 : 260} fromOpacity={pushesChapters ? 1 : editing ? 0 : .84} data-dir={direction.current} inert={busy || leaving || checkingDevice || chooseRecovery || storageState==='loadError'}>
            <div className="nf-intake-title">
              {supportField && chapter.key===startAt && <p className="wi-applied-note" role="status">طلب فريق وُدَين مراجعة: {supportField}</p>}
              <svg className="nf-intake-ridge" viewBox="0 0 160 48" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <path d="M-10 23 Q20 9 53 24 T115 27 Q137 16 165 19" />
                <path d="M-10 30 Q21 18 53 31 T116 33 Q142 23 165 26" />
              </svg>
              {!editing ? chapter.key === 'preferences' ? <ChapterArt name="introduction" fallback={<LogoHero size="small"/>}/> : chapter.key === 'readiness' ? <ChapterArt name="formal-step"/> : <LogoHero size="small"/> : <div className="nf-intake-heading-tools"><div className="nf-intake-seal" aria-hidden="true"><Icon size={21} strokeWidth={1.55} /></div></div>}
              {assessmentStep && editing ? <details className="nf-intake-section-guide"><summary aria-label={`عن هذا القسم: ${chapter.title}`}><h1 ref={heading} tabIndex={-1}>{chapter.title}</h1><ChevronLeft size={14} aria-hidden="true"/></summary><p>{chapter.note}</p></details> : <>
                <h1 ref={heading} tabIndex={-1}>{editing ? (chapter.key==='story' && storyPart==='work' ? 'العمل والدراسة' : editorTitles[chapter.key]) : chapter.key === 'review' ? 'ملفك قبل الإرسال' : chapter.key === 'identity' && !editing ? 'نبدأ بك' : chapter.key === 'preferences' && p.gender === 'woman' ? 'كيف تودّين أن يبدأ التعارف؟' : chapter.title}</h1>
                {!editing && chapter.key !== 'preferences' && chapter.key !== 'avatar' && <p>{chapter.key==='identity'?'هذه التفاصيل تظهر في ملفك.':chapter.note}</p>}
              </>}
            </div>
            <div className="flow-form nf-intake-fields">
              {usesBasicSlides && !checkingDevice && !chooseRecovery && <SignupBasicsSlides privateNotes={memberNotes?.writing} nextStep={memberNotes?.plan?.text} trackingOwner={trackRegistration?draftOwner:undefined} reviewing={draft.returnToReview} optionalPublication={entryAuthorized} key={`${chapter.key}:${interviewRevision}`} ref={basicSlides} onProgress={(index, total, ready) => setSlideStep(current => current?.chapter === chapter.key && current.index === index && current.total === total && current.ready === ready ? current : { chapter: chapter.key, index, total, ready })} chapter={chapter.key} answers={p} update={update} gender={selectGender} consents={consents} consent={chooseConsent} required={includeCompatibility} familyEntry={familyRegistration && !initial}/>}
              {initial && chapter.key === 'identity' && <>
                <MemberNameFields answers={p} update={update} required={Boolean(initial.firstName || p.firstName || p.lastName)} savedNames={initial}/>
                <ChoiceSelect {...field('city')} label="مدينة الإقامة" value={p.city} onChange={city=>update({city})} options={cityOptions} placeholder="اختر مدينتك" required/>
                {!initial.birthDate && <label className="nf-birthday-row"><span>تاريخ الميلاد · ميلادي</span>
                  <input {...field('birthDate')} type="date" dir="ltr" autoComplete="bday" value={p.birthDate??''} max={latestAdultBirthday()} min="1900-01-01"
                    onChange={e=>{const birthDate=e.target.value;update({birthDate,age:String(ageFromBirthday(birthDate)??initial.age)});}}/></label>}
                <section className="pe-verified" aria-label="بيانات التسجيل"><h2><LockKeyhole size={15}/>بيانات التسجيل</h2>
                  <dl>{(initial.firstName || initial.lastName) && <div><dt>الاسم الرسمي</dt><dd>{[initial.firstName,initial.lastName].filter(Boolean).join(' ')}</dd></div>}
                  <div><dt>الجنس</dt><dd>{initial.gender==='woman'?'امرأة':'رجل'}</dd></div>
                  <div><dt>{initial.birthDate?'تاريخ الميلاد':'العمر المسجّل'}</dt><dd>{initial.birthDate ? <bdi>{initial.birthDate}</bdi> : arabicNumber(initial.age)+' عامًا'}</dd></div></dl>
                  <details><summary>طلب تصحيح بيانات التسجيل</summary><SupportContact subject="تصحيح بيانات التسجيل"/></details>
                </section>
              </>}
              {editing && chapter.key === 'story' && <>
                {storyPart !== 'bio' && <>
                  <ChoiceSelect {...field('profession')} label="مجال العمل" value={p.profession} options={professionOptions} placeholder="اختر المجال" required onChange={profession=>update({profession})}/>
                  <ChoiceSelect {...field('education')} label="المؤهل التعليمي" value={p.education??''} options={educationOptions} placeholder="اختر المؤهل" allowClear onChange={education=>update({education})}/>
                </>}
                {storyPart !== 'work' && <>
                  <label className="pe-bio-label">نبذة عنّي<textarea {...field('bio')} value={p.bio} onChange={e=>update({bio:e.target.value})} maxLength={1200} rows={4} required/></label>
                  {includeCompatibility && consents.assessment && <InterestPicker inEditor initialOpen={!p.interestIds?.length} interestIds={p.interestIds??[]} onChange={interestIds=>update({interestIds})}/>}
                  <ProfilePromptFields editing answers={p} update={update} invalidField={error?.field}/>
                  <ChoiceSelect {...field('marriageIntent')} label="نيّتي من التعارف" value={p.marriageIntent??''} searchable={false} allowClear placeholder="اختر ما يناسبك" options={['تعارف جاد يهدف إلى الزواج','مستعد للخطوة الرسمية عند التوافق','أبحث عن توافق قبل تحديد الموعد'].map(value=>({value,label:value}))} onChange={marriageIntent=>update({marriageIntent})}/>
                </>}
              </>}
              {editing && chapter.key === "details" && <>
                <details className="pe-traits"><summary>خصوصية التفاصيل<small>{consents.sensitiveProfile&&consents.sensitivePublication?'تظهر في ملفي':consents.sensitiveProfile?'خاصة للتوافق':'المعالجة متوقفة'}</small><ChevronLeft size={15} aria-hidden="true"/></summary>
                  <ConsentGate kind="sensitiveProfile" checked={consents.sensitiveProfile} change={v=>chooseConsent('sensitiveProfile',v)} compact/>
                  {consents.sensitiveProfile&&<ConsentChoice kind="sensitivePublication" checked={consents.sensitivePublication} change={v=>chooseConsent('sensitivePublication',v)}/>}
                </details>
                <MarriageBasicsFields required={!editing&&includeCompatibility} value={p.marriageBasics} sensitiveAllowed={consents.sensitiveProfile} gender={p.gender} onChange={marriageBasics => update({ marriageBasics })} /></>}
              {chapter.key === "avatar" && p.gender === "man" && <MensPhotoChoice change={portraitChange} onChange={setPortraitChange} existing={initial?.portrait} source={portraitSource} immediateVerification={!demo&&!!portraitSource} consented={consents.photo} onConsent={v=>chooseConsent('photo',v)} onBusy={setPhotoBusy}/>}
              {chapter.key === "avatar" && p.gender === "woman" && <ProfilePhotoChoice compact={!editing} avatar={p.publicAvatar} onAvatar={publicAvatar=>update({publicAvatar})} inferred={{style:p.marriageBasics?.dressStyle??'hijab',skinTone:p.marriageBasics?.skinTone??'tone_4'}} change={portraitChange} onChange={setPortraitChange} existing={initial?.portrait} source={portraitSource} immediateVerification={!demo&&!!portraitSource} consented={consents.photo} consentError={error?.field==='consent'?error.text:undefined} onConsent={v=>chooseConsent('photo',v)} sensitiveAllowed={consents.sensitiveProfile} onSensitiveConsent={()=>move('details')} onBusy={setPhotoBusy} revealPolicy={portraitPolicy} onPolicyChange={setPortraitPolicy}/>}
              {((editing&&['criteria','personality','compatibility','beena'].includes(chapter.key)&&!consents.assessment)||(!editing&&chapter.key==='compatibility'&&!consents.assessment))&&<ConsentGate kind="assessment" checked={consents.assessment} change={v=>chooseConsent('assessment',v)} compact={!editing} required={!editing}/>}
              {chapter.key === 'beena' && consents.assessment && <>
                <BeenaFields key={interviewRevision} value={p.beena} onChange={beena=>update({beena})} storyReview={!demo} registration={!editing} remainingOnly={!editing&&!reviewAllBeena}/>
              </>}
              {criteriaSteps && <CriteriaSteps ref={basicSlides} key={`criteria:${interviewRevision}`} reviewing={draft.returnToReview} feedback={error} onAnswered={ms => noteCard(signalOwner, 'criteria', ms)}
                confirmedKeys={confirmedProfileProposals.current.filter(item=>item.fieldId.startsWith('partnerCriteria.')).map(item=>item.fieldId.slice('partnerCriteria.'.length))}
                required={includeCompatibility} value={p.partnerCriteria} sensitiveAllowed={consents.sensitiveProfile} gender={p.gender} basics={p.marriageBasics}
                onBasics={patch => update({ marriageBasics: { ...p.marriageBasics, ...patch } })}
                onChange={partnerCriteria => update({ partnerCriteria })}
                onProgress={(index, total, ready) => setSlideStep({ chapter: 'criteria', index, total, ready })}
                extra={p.personalityVersion === 'personality-v2' ? { title: p.gender === 'man' ? 'وش ترتاح له في شخصية شريكتك؟' : 'وش ترتاح له في شخصية شريكك؟', note: 'اختياري. حدّد ما يهمك فقط.', node: <PartnerTraitFields p={p} update={update}/> } : undefined}/>}
              {!criteriaSteps && chapter.key === "criteria" && consents.assessment && <PartnerCriteriaFields reviewing={draft.returnToReview} feedback={error}
                confirmedKeys={confirmedProfileProposals.current.filter(item=>item.fieldId.startsWith('partnerCriteria.')).map(item=>item.fieldId.slice('partnerCriteria.'.length))}
                required={!editing&&includeCompatibility} value={p.partnerCriteria} sensitiveAllowed={consents.sensitiveProfile} gender={p.gender} basics={p.marriageBasics} onChange={partnerCriteria => update({ partnerCriteria })} />}
              {consents.assessment && p.personalityVersion === 'personality-v2' &&
                chapter.key === (editing ? 'personality' : 'criteria') && !criteriaSteps && (editing ? <details className="pe-traits"><summary>ما يناسبني في شخصية الشريك<ChevronLeft size={15} aria-hidden="true"/></summary><PartnerTraitFields p={p} update={update}/></details> : <PartnerTraitFields p={p} update={update}/>)}
              {chapter.key === "personality" && consents.assessment && <>
                <TraitProfile answers={p}/>
                {editing || !interviewAuth ? <PersonalityFields initialField={supportField} version={p.personalityVersion} answers={p.personalityAnswers ?? {}} onChange={update} registration={!editing} /> : <>
                  {savedPersonalityCount>0 ? <div className="wi-onboarding-summary"><div><CheckCheck size={18} aria-hidden="true"/><p><strong>{savedPersonalityCount===personalityQuestions.length ? 'ملامحك مؤكدة' : 'نبني على ما أكّدته'}<small>{arabicNumber(savedPersonalityCount)} من {arabicNumber(personalityQuestions.length)} ملمحًا</small></strong>{savedPersonalityCount < personalityQuestions.length && <span>أكمل الإجابات المتبقية.</span>}</p></div><button type="button" onClick={()=>{setReviewAllPersonality(value=>!value);setPersonalityDirect(true);}}>{reviewAllPersonality ? 'إظهار المتبقي فقط' : 'مراجعة ملامح شخصيتي'}<ChevronLeft size={14}/></button></div> : <InterviewEntry available open={()=>setInterviewOpen(true)}/>}
                  {savedPersonalityCount>0&&savedPersonalityCount<personalityQuestions.length&&<div className="wi-personality-actions"><MotionPressButton className="wi-button wi-button-primary" onClick={()=>setInterviewOpen(true)}>أكمل ملامحي عبر الحوار<ArrowLeft size={17}/></MotionPressButton></div>}
                  {(savedPersonalityCount<personalityQuestions.length||reviewAllPersonality)&&<details className="wi-manual wi-personality-manual" open={personalityDirect||reviewAllPersonality||undefined}><summary><span>{savedPersonalityCount===personalityQuestions.length ? 'مراجعة الإجابات وتعديلها' : 'أفضّل إكمال المتبقي مباشرة'}</span><ChevronLeft size={16}/></summary><PersonalityFields initialField={supportField} version={p.personalityVersion} key={`${interviewRevision}:${reviewAllPersonality}`} answers={p.personalityAnswers ?? {}} onChange={update} registration remainingOnly={!reviewAllPersonality}/></details>}
                </>}
              </>}
              {chapter.key === "compatibility" && consents.assessment && <>
                {editing ? <>
                  {assessmentMove && <p className="wi-applied-note" role="status"><Check size={15}/>{assessmentMove.kept > 0
                    ? `تجدّدت أسئلة التوافق. حفظنا ${arabicNumber(assessmentMove.kept)} من ${arabicNumber(assessmentMove.total)} مواضيع، وأكمل الباقي مع لونا أو هنا.`
                    : 'تجدّدت أسئلة التوافق. أجب عنها مع لونا أو هنا.'}</p>}
                  {p.assessmentVersion === 'marriage-v4' && <InterviewEntry available={!!interviewAuth} open={() => setInterviewOpen(true)}/>}
                  {interviewApplied && <p className="wi-applied-note" role="status"><Check size={15}/>أُضيفت إجاباتك.</p>}
                  <CompatibilityFields profileEditor initialField={supportField} version={p.assessmentVersion} childrenCount={p.marriageBasics?.childrenCount} partnerChildren={p.partnerCriteria?.children} gender={p.gender || undefined} interestIds={p.interestIds ?? []} surveyAnswers={p.surveyAnswers ?? {}} hardRequirements={p.hardRequirements ?? []} priorityCategories={p.priorityCategories ?? []} onChange={update}/>
                </> : <div className="nf-session-stage" data-field="surveyAnswers" tabIndex={-1}>
                  {assessmentApproved ? <div className="wi-onboarding-summary"><div><CheckCheck size={22}/><p><strong>ملخصك معتمد</strong></p></div><button type="button" onClick={()=>setInterviewOpen(true)}>عرض الملخص<ChevronLeft size={15}/></button></div> : <>
                    {interviewAuth && <InterviewEntry registration bare available open={()=>setInterviewOpen(true)}/>}
                    {!(demo||preview)&&!interviewAuth&&<p role="alert" className="nf-intake-error">تعذّر فتح الجلسة. سجّل الدخول مجددًا للمتابعة.</p>}
                  </>}
                  {showManualAssessment && <div className="nf-session-fallback">
                    <p className="nf-intake-note">{demo||preview?'هذه معاينة للأسئلة. عند التسجيل تبدأ جلسة التوافق مع لونا.':'تعذّر إكمال الحوار. نكمل النقاط المتبقية هنا، وإجاباتك السابقة محفوظة.'}</p>
                    <HybridAssessment key={interviewRevision} direct manualCatalog={{practical:p.assessmentVersion, personality:p.personalityVersion}} initialField={supportField}
                      memberId={demo || preview ? undefined : draftOwner} choices={manualChoices} savedChoices={manualChoices}
                      childrenCount={p.marriageBasics?.childrenCount} partnerChildren={p.partnerCriteria?.children} gender={p.gender || undefined}
                      unresolvedPartnerIds={p.hardRequirements?.map(id => `preference:${id}:partner`)} disabled={formBlocked}
                      onChange={choices => saveAssessmentChoices(choices,'manual')}
                      reviewOptions={<PublicPlanChoices p={p} update={update}/>}
                      onComplete={() => form.current?.requestSubmit()}/>
                    <CompatibilityFields extrasOnly registration required remainingOnly version={p.assessmentVersion}
                      childrenCount={p.marriageBasics?.childrenCount} partnerChildren={p.partnerCriteria?.children}
                      interestIds={p.interestIds ?? []} surveyAnswers={p.surveyAnswers ?? {}} hardRequirements={p.hardRequirements ?? []}
                      priorityCategories={p.priorityCategories ?? []} onChange={update}/>
                  </div>}
                  {assessmentApproved && <PublicPlanChoices p={p} update={update}/>}
                </div>}
              </>}
              {chapter.key === "preferences" && <>
                {/* One group of rows, like the picker groups of the opening chapters. */}
                <div className="nf-pref-group">
                <details className="nf-age-range">
                  <summary className="nf-sheet-choice-row">
                    <span className="nf-sheet-choice-label">العمر المناسب للشريك</span>
                    <span className="nf-sheet-choice-value">{p.preferredMinAge === '18' && p.preferredMaxAge === '110'
                      ? 'أي عمر' : `${arabicNumber(Number(p.preferredMinAge))} إلى ${arabicNumber(Number(p.preferredMaxAge))} عامًا`}</span>
                    <ChevronLeft size={17} aria-hidden="true"/>
                  </summary>
                  <div className="nf-age-range-options">
                    <div className="field-pair">
                      {(['preferredMinAge','preferredMaxAge'] as const).map(key => {
                        const minimum = key === 'preferredMinAge';
                        const options = ageOptions.filter(option => minimum
                          ? !p.preferredMaxAge || Number(option.value) <= Number(p.preferredMaxAge)
                          : !p.preferredMinAge || Number(option.value) >= Number(p.preferredMinAge));
                        return <ChoiceSelect key={key} {...field(key)} label={minimum ? 'من عمر' : 'إلى عمر'}
                          value={p[key]} onChange={value=>update({[key]:value})} options={options} required/>;
                      })}
                    </div>
                    {(p.preferredMinAge !== '18' || p.preferredMaxAge !== '110') && <button type="button" className="f-link"
                      onClick={() => update({preferredMinAge:'18',preferredMaxAge:'110'}, {...current.current.lunaFields, preferredMinAge:'manual', preferredMaxAge:'manual'})}>أي عمر</button>}
                  </div>
                </details>
                {p.gender === 'woman' && (
                  <SavedPreference saved={!editing && !draft.returnToReview && Boolean(p.marriageBasics?.mahrRange)}
                    summary={`نطاق المهر · ${p.marriageBasics?.mahrRange ? mahrRanges[p.marriageBasics.mahrRange] : ''}`} label="نطاق المهر" value={p.marriageBasics?.mahrRange ? mahrRanges[p.marriageBasics.mahrRange] : undefined}>
                  <ChoiceSelect id="nf-mahr-range" searchable={false} label="نطاق المهر" value={p.marriageBasics?.mahrRange ?? ''} placeholder="اختياري" allowClear
                    options={Object.entries(mahrRanges).map(([value,label]) => ({ value, label }))}
                    onChange={value => update({ marriageBasics: { ...p.marriageBasics, mahrRange: value ? value as keyof typeof mahrRanges : undefined } })}/>
                  </SavedPreference>
                )}
                <SavedPreference saved={!editing && !draft.returnToReview && !!p.familyPreference.trim()} summary={`وقت إشراك الأهل: ${p.familyPreference}`} label="إشراك الأهل" value={p.familyPreference}>
                  <fieldset className="nf-family-choice" data-field="familyPreference" tabIndex={-1}><legend>{p.gender === 'woman' ? 'متى تفضّلين إشراك الأهل؟' : 'متى تفضّل إشراك الأهل؟'}</legend><div>{['من البداية','بعد التعارف الأول','نتفق على ذلك لاحقًا'].map(value=><MotionPressButton type="button" key={value} aria-pressed={p.familyPreference===value} onClick={()=>update({familyPreference:value})}><span>{value}</span>{p.familyPreference===value&&<Check size={15} aria-hidden="true"/>}</MotionPressButton>)}</div></fieldset>
                </SavedPreference>
                <div className="nf-intake-private"><label className="nf-pref-contact"><span>وسيلة التواصل</span><input {...field("contact")} dir="auto" autoComplete="off" type="text" value={p.contact} onChange={e => update({ contact: e.target.value })} maxLength={180} required placeholder="بريد أو رقم جوال" /></label></div>
                </div>
                <p className="nf-pref-note"><LockKeyhole size={13} aria-hidden="true" />{p.gender === 'woman' ? 'نطاق المهر يظهر فقط إذا اخترتِه. ' : ''}وسيلة التواصل خاصة، تظهر بعد موافقتكما معًا فقط.</p>
              </>}
              {chapter.key === 'readiness' && <div data-field="membershipReadiness" tabIndex={-1}>
                <ReadinessStep plan={memberNotes?.plan} answers={p} value={p.membershipReadiness ?? {}} familyPreference={p.familyPreference} formalTiming={p.surveyAnswers?.marriage_timeline}
                  onChange={membershipReadiness => update({ membershipReadiness })}/>
              </div>}
              {chapter.key === "review" && <>
                {editing && matchingChanged && <section className="pe-edit-notice" aria-label="تحديث التوافق"><strong>{editDate?'موعد تحديث التوافق':'قبل اعتماد إجابات التوافق'}</strong><p>{matchingNote}</p>
                  {editDate && <button className="nf-intake-policy" type="button" onClick={()=>{update(restoreMatchingAnswers(originalAnswers,p));setError(null);}}>التراجع عن تغييرات التوافق فقط</button>}</section>}
                {!editing&&<ProfilePreview answers={{...reviewAnswers,...publicSensitiveFields({...reviewAnswers,signupConsents:consents})}} photoUrl={portraitChange===null?null:portraitChange?.url} portraitSource={portraitSource}/>}
                {!editing && includeCompatibility && p.marriageBasics?.childrenCount === undefined && <p className="nf-intake-private"><strong>يحتاج إجابة</strong> · عدد الأبناء. <button type="button" className="nf-intake-policy" onClick={() => move('details', true)}>تحديد عدد الأبناء</button></p>}
                {!editing && includeCompatibility && p.membershipReadiness?.family && p.membershipReadiness?.nextStep && <ReadinessResult value={p.membershipReadiness ?? {}} familyPreference={p.familyPreference} formalTiming={p.surveyAnswers?.marriage_timeline} answers={p} edit={() => move('readiness', true)}/>}
                {!editing && <div className="nf-studio-finish"><div><strong>أقسام ملفك</strong><p>اضغط أي قسم لمراجعته أو تعديله.</p></div></div>}
                <Review p={reviewAnswers} original={editing?originalAnswers:undefined} edit={step => move(step, true)} withCompatibility={includeCompatibility} registration={!editing} changed={editing?changedSections:undefined} portraitChange={portraitChange} portraitSource={portraitSource} portraitPolicy={portraitPolicy} sensitivePublication={consents.sensitiveProfile&&consents.sensitivePublication}/>
                {includeCompatibility && <ReviewAudience registration={!editing}/>}
                {!editing && !previouslyApproved && <HeardAboutChips live={!demo}/>}
                {previouslyApproved && <p className="nf-intake-note"><ShieldCheck size={16} aria-hidden="true" />تعديل الملف العام متاح مرة كل ٣٠ يومًا ويعيده للمراجعة. تبقى المحادثات المقبولة متاحة، ويرى الطرف الآخر النص المعتمد السابق دون الصورة حتى اعتماد التعديل. يتوقف الظهور والطلبات الجديدة مؤقتًا، ويستمر اشتراك Apple إلى أن تغيّره من إعدادات الاشتراك. نشر قصة جديدة في «بيننا» يخضع لمراجعة الملف العام.</p>}
                {profileReviewPending ? <p className="nf-intake-note">نراجع تعديلات ملفك الآن. تقدر ترسل التصحيحات المطلوبة قبل موعد التعديل القادم.</p> : previouslyApproved && nextPublicProfileEditAt && Date.parse(nextPublicProfileEditAt)>Date.now() && <p className="nf-intake-note">موعد تعديل ملفك العام التالي: {new Date(nextPublicProfileEditAt).toLocaleString('ar-SA',{calendar:'gregory',timeZone:'Asia/Riyadh',dateStyle:'long',timeStyle:'short'})} بتوقيت السعودية. تعديلاتك تنحفظ وتُرسل في موعدك.</p>}
                <SignupConsentReview family={isFamilyManaged(p)} recorded={Object.values(recordedAccountAgreements(initial?.signupConsents ?? accountAgreements)).every(Boolean)} requiredAssessment={!editing&&includeCompatibility} requiredSensitive={!editing&&includeCompatibility} optionalPublication={entryAuthorized} value={consents} change={chooseConsent} onPrivacy={onPrivacy} preview={preview}/>
                {(requiresIntegrity || requiresRecord) && <div className="nf-review-agreements">
                {requiresIntegrity && <label className="nf-consent-choice">
                  <input {...field('applicationIntegrity')} type="checkbox" required checked={integrityAccepted} onChange={event => {
                    setIntegrityAccepted(event.target.checked);
                    if (error?.field === 'applicationIntegrity') setError(null);
                  }}/>
                  <span><strong>أقرّ بصدق إجاباتي وأقبل سياسة الحظر الدائم</strong><small>{applicationIntegrityRule}</small></span>
                </label>}
                {requiresRecord && <label className="nf-consent-choice">
                  <input {...field('registrationRecord')} type="checkbox" required checked={recordAccepted} onChange={event => {
                    setRecordAccepted(event.target.checked);
                    if (error?.field === 'registrationRecord') setError(null);
                  }}/>
                  <span><strong>{registrationRecordAgreement.title}</strong><small>{isFamilyManaged(p) ? registrationRecordAgreement.familyDetail : registrationRecordAgreement.detail}</small></span>
                </label>}
                </div>}
              </>}
            </div>
          </MotionReveal>
          {journeyOpen && <JourneyPreview stages={journeyStages} onBack={() => setJourneyOpen(false)}
            onStart={() => { setJourneyOpen(false); move('compatibility'); }}/>}
          {!editing && <>
            {draftDetails}
            {assessmentStep && <WhyWudayn label="كيف تتحول إجاباتي إلى توافق مفهوم؟"/>}
            {photoWarning}
          </>}
          </div>
          <footer className="nf-intake-actions">
            {editing && validationNotice}
            {!showManualAssessment &&
              <MotionPressButton type="submit" className='f-primary' disabled={formBlocked || (chapter.key==='review' && matchingChanged && Boolean(editDate))}><span>{submitLabel}</span>{chapter.key === "review" ? <Check size={18} aria-hidden="true" /> : <ArrowLeft size={18} aria-hidden="true" />}</MotionPressButton>}
            <KeyboardDismiss/>
            {editing && draftDetails}
          </footer>
        </form>
       </>}
       {editing && photoWarning}
      </div>
      {interviewAuth && (consents.assessment || lunaChapter) && <InterviewPanel
        registration={lunaChapter}
        header={<><header className="nf-intake-header">
          <button className="f-icon" type="button" data-nf-back onClick={() => {
            // Inside Luna's questions, back retraces the questions first; it leaves the chapter only from the first one.
            if (!window.dispatchEvent(new Event('wudayn:luna-back', { cancelable: true }))) return;
            setInterviewOpen(false); goBack();
          }} disabled={busy || leaving} aria-label="رجوع"><ArrowRight size={19} aria-hidden="true" /></button>
          <RegistrationProgress stages={milestones} index={milestoneIdx} step={lunaPhase === null ? { index: 0, total: 1 } : { index: lunaPhase, total: sessionSteps.length, label: sessionSteps[lunaPhase] }}/>
        </header>{familyLine}</>}
        onConsent={() => { void chooseConsent('assessment', true); }}
        onPhase={setLunaPhase}
        onContinue={() => { setInterviewOpen(false); void saveProgressNow(); window.setTimeout(() => form.current?.requestSubmit(), 0); }}
        onAssessmentVersion={legacy => { const saved=current.current.answers; const next=interviewDraftVersion(saved,legacy); if (!editing && next!==saved) update(next); }}
        key={draftOwner + ':' + (interviewAuth.testSession ?? interviewAuth.token ?? '')}
        initialField={supportField} open={interviewOpen} auth={interviewAuth} onboarding={!editing}
        measurementOwner={trackRegistration ? draftOwner : undefined}
        gender={p.gender || undefined} memberName={isFamilyManaged(p) ? undefined : p.firstName?.trim() || undefined}
        profileContext={profileContextFromAnswers(p, consents.sensitiveProfile)}
        assessmentContext={assessmentContextFromAnswers(p)} hardRequirements={p.hardRequirements}
        onStructuredDraftChange={saveAssessmentChoices}
        onProfileApply={applyCapturedProfile} onProfileRetract={retractCapturedProfile}
        sensitiveProfileAllowed={consents.sensitiveProfile}
        familyRelation={isFamilyManaged(p) ? p.familyRelation || 'relative' : undefined}
        consentGranted={consents.assessment && (entryAuthorized || draft.permissions?.interview === true)}
        onUnavailable={() => { if (trackRegistration) launchEvent('error', 'compatibility', draftOwner); setFallbackAvailable(true); }}
        onClose={() => { setInterviewOpen(false); void saveProgressNow(); }}
        onDirectQuestions={() => {
          setInterviewOpen(false);
          setAssessmentPath('questions');
          if (current.current.step === 'personality') setPersonalityDirect(true);
        }}
        onFallbackApply={confirmed => {
          const saved = current.current.answers;
          const reviewed = applyInterviewAnswers({}, confirmed.filter(item => item.kind !== 'beena'));
          update({
            surveyAnswers: { ...reviewed.surveyAnswers, ...saved.surveyAnswers },
            personalityAnswers: { ...reviewed.personalityAnswers, ...saved.personalityAnswers },
          });
          setInterviewRevision(value => value + 1);
          setAssessmentPath('questions');
          void saveProgressNow();
        }}
        onApply={(confirmed, document) => {
          if (draftOwner && consentRef.current.assessment) setInterviewNotes({ owner: draftOwner, writing: writingNotes(document), plan: privateNextStep(document) });
          setAiComplete(true);
          update(applyInterviewAnswers(current.current.answers, !editing ? confirmed.filter(item => item.kind !== 'beena') : confirmed));
          const meeting = current.current.answers.marriageBasics?.meetingPreference ? undefined : meetingFromNextStep(privateNextStep(document)?.text);
          if (meeting) update({ marriageBasics: { ...current.current.answers.marriageBasics!, meetingPreference: meeting } });
          setInterviewApplied(true);
          setInterviewRevision(value => value + 1);
          setAssessmentPath('questions');
          setReviewAllBeena(false);
          setReviewAllPersonality(false);
          setPersonalityDirect(false);
          void saveProgressNow();
        }}
      />}
    </main>
  );
}
import {WhyWudayn} from '../WhyWudayn';
