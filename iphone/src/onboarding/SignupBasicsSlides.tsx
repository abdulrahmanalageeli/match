import { PrivateWritingNotes, type WritingNotes } from './PrivateWritingNotes';
import { MemberNameFields } from './MemberNameFields';
import { ChapterArt, type ChapterArtName } from './ChapterArt';
import { LogoHero } from './LogoHero';
import { dimensionsForVersion } from '../compatibility/practical-catalog';
import { familyContext } from './familyContext';
import { launchEvent } from '../launchEvents';
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { feedback as haptic } from '../feedback/haptics';
import { CalendarDays, Check, ChevronLeft, Eye, MapPin, Pencil, UsersRound } from '../BrandIcons';
import { MotionPressButton, MotionReveal } from '../motion/Reanimated';
import { SheetChoiceSelect } from '../ui/SheetChoiceSelect';
import { cityOptions, professionOptions, professionShortcuts, educationOptions, educationShortcuts, nationalityChoicesFor } from '../profile/profileOptions';
import { ageFromBirthday, latestAdultBirthday } from '../profile/birthday';
import { profilePrompts } from '../profile/profilePrompts';
import { ProfilePromptFields } from './ProfilePromptFields';
import { MarriageBasicsFields, type DetailQuestion } from './MarriageFields';
import type { MarriageBasics } from '../compatibility/marriage';
import { ConsentChoice, ConsentGate } from '../legal/ConsentChoices';
import type { SignupConsents } from '../legal/consent';
import { arabicNumber, isFamilyManaged, remainingDetailFields, type Answers, type Chapter } from './draft';
import { familyAttestationVersion, familyRelationChoices, familyVoice } from '../family/managed';
import { generatedBio } from './profileDraftFallback';
import './signup-slides.css';
import '../family/family-registration.css';

export type SignupSlidesHandle = { advance: () => boolean; back: () => boolean };
const details = ['المظهر واللباس','اللغات والتواصل','الخلفية والعائلة','بداية تناسبك','الزواج والتعدد','الأبناء والعادات','الدين في حياتي','خطط الحياة الزوجية'];
/** Details ask one question per screen; ids are slide*10+n so each question keeps its topic. */
type DetailStep = { id: number; key: DetailQuestion; fields: (keyof MarriageBasics)[];
  /** Questions of the same topic asked on this screen too, so short pairs share one screen. */
  also?: { id: number; key: DetailQuestion }[] };
const detailSteps: DetailStep[] = [
  {id:10, key:'body', fields:['heightCm','weightKg']},
  {id:11, key:'skinTone', fields:['skinTone']},
  {id:12, key:'dress', fields:['dressStyle','dressFlexibility']},
  {id:20, key:'languages', fields:['spokenLanguages','preferredLanguage','languageOpenness'], also:[{id:21, key:'languageOpenness'}]},
  {id:30, key:'nationality', fields:['nationality','tribalBackground'], also:[{id:31, key:'tribal'}]},
  {id:40, key:'marriageTimeline', fields:['marriageTimeline']},
  {id:41, key:'meetingPreference', fields:['meetingPreference']},
  {id:50, key:'maritalStatus', fields:['maritalStatus','currentWives','polygynyPreference'], also:[{id:51, key:'polygynyPreference'}]},
  {id:60, key:'childrenCount', fields:['childrenCount','smoking'], also:[{id:61, key:'smoking'}]},
  {id:62, key:'hobbies', fields:['hobbies']},
  {id:70, key:'religiousAffiliation', fields:[]},
  {id:71, key:'prayerPractice', fields:[]},
  {id:80, key:'plans', fields:[]},
];
const detailStep = (id: number) => detailSteps.find(step => step.id === id);
function detailTitle(key: DetailQuestion, gender?: string) {
  const woman = gender === 'woman';
  return ({
    body: 'كم طولك ووزنك؟', skinTone: 'وش أقرب درجة للون بشرتك؟', dress: 'وش لباسك الحالي؟',
    languages: woman ? 'وش اللغات اللي تتحدثينها؟' : 'وش اللغات اللي تتحدثها؟', languageOpenness: 'إذا اختلفت لغتكما، وش يناسبك؟',
    nationality: 'جنسيتك وأصلك', tribal: 'خلفيتك القبلية',
    marriageTimeline: woman ? 'متى تتمنين يتم الزواج نفسه؟' : 'متى تتمنى يتم الزواج نفسه؟',
    meetingPreference: woman ? 'كيف تفضّلين ترتيب اللقاء؟' : 'كيف تفضّل ترتيب اللقاء؟',
    maritalStatus: 'حالتك الاجتماعية', polygynyPreference: woman ? 'وش موقفك من التعدد؟' : 'وش موقفك من التعدد مستقبلًا؟',
    childrenCount: 'كم عدد أبنائك؟', smoking: woman ? 'هل تدخّنين؟' : 'هل تدخّن؟', hobbies: woman ? 'وش هواياتك؟' : 'وش هواياتك؟',
    religiousAffiliation: 'مذهبك', prayerPractice: 'الصلاة في حياتك', plans: woman ? 'كيف تتخيّلين حياتكم الزوجية؟' : 'كيف تتخيّل حياتكم الزوجية؟',
  } satisfies Record<DetailQuestion, string>)[key];
}
function detailSubtitle(key: DetailQuestion, gender?: string) {
  const woman = gender === 'woman';
  const choose = woman ? 'اختاري' : 'اختر';
  return ({
    body: 'يظهر في ملفك بالأرقام التي تكتبها.', skinTone: `${choose} الدرجة الأقرب لك.`,
    dress: 'نسأل لأن بعض الأعضاء يهتمون باللباس. يظهر في ملفك.', languages: woman ? 'اختاري كل لغة تتحدثينها.' : 'اختر كل لغة تتحدثها.',
    nationality: 'مدينة الأصل اختيارية.', tribal: 'نسأل لأن بعض الأعضاء يهتمون بها. تظهر في ملفك بموافقتك.',
    marriageTimeline: 'الزواج نفسه، بعد الخطوة الرسمية. يظهر في ملفك.', meetingPreference: 'واللقاء قبل الخطوة الرسمية.',
    // The sensitive questions say why they are asked and who sees the answer before the member decides.
    maritalStatus: 'نسأل لنعرّفك على من يناسب وضعك. تظهر حالتك في ملفك.',
    polygynyPreference: woman ? 'الزواج برجل متزوج، أو التعدد لاحقًا. نسأل حتى ما نعرّفك على من يختلف معك فيه. يظهر في ملفك، إلا إذا اخترتِ «أفضل مناقشته لاحقًا».'
      : 'نسأل حتى ما نعرّفك على من يختلف معك فيه. يظهر في ملفك، إلا إذا اخترت «أفضل مناقشته لاحقًا».',
    childrenCount: `${choose} «دون أبناء» إن لم يكن لديك أبناء.`, smoking: woman ? 'اختاري ما تستخدمينه غالبًا.' : 'اختر ما تستخدمه غالبًا.',
    hobbies: woman ? 'اختاري أو اكتبي بكلماتك، من هواية إلى ثمان. تظهر في ملفك.' : 'اختر أو اكتب بكلماتك، من هواية إلى ثمان. تظهر في ملفك.',
    religiousAffiliation: 'اختياري. يظهر في ملفك بموافقتك.', prayerPractice: 'اختياري. يظهر في ملفك بموافقتك.',
    plans: woman ? 'اختياري. اختاري اللي تحبين يظهر في ملفك، وإجابات التوافق تبقى خاصة.' : 'اختياري. اختر اللي تحب يظهر في ملفك، وإجابات التوافق تبقى خاصة.',
  } as Partial<Record<DetailQuestion, string>>)[key];
}
const storyTitles = ['عملك ودراستك','خلّنا نسمع منك','ثلاث لمحات عنك','وش يعبّر عن استعدادك للزواج؟'];
const identityTitles = ['وش اسمك؟','متى يوم ميلادك؟','مدينة إقامتك وجنسيتك','حالتك الاجتماعية','وش تحب نناديك؟','أنت رجل أو امرأة؟'];
// The existing validation IDs stay stable when related parts share a screen.
const publicNamePart = 4;
// Gender comes first and answers with a single tap, so later art and wording can follow it.
const genderPart = 5;
// Official and public names share one step: what stays private, then what members see.
const identityPages = [[genderPart],[0,publicNamePart],[1,2],[3]];
// A relative registering a family member first says who they are to that person.
const relationPart = 6;
const familyIdentityPages = [[genderPart],[relationPart],[0,publicNamePart],[1,2],[3]];
const storyPages = [[0],[1,3],[2]];
const birthdayFormatter = new Intl.DateTimeFormat('ar-SA', {
  calendar: 'gregory', numberingSystem: 'arab', day: 'numeric', month: 'long', year: 'numeric',
});
const birthdayPartLabels = {day: 'اليوم', month: 'الشهر', year: 'السنة'} as const;
const cityShortcuts = ['الرياض','جدة','الدمام'];
export function signupSlideCount(chapter: Chapter, family = false) {
  return chapter === 'identity' ? (family ? familyIdentityPages : identityPages).length : chapter === 'story' ? storyPages.length : 9;
}

function identityIssue(p: Answers, part: number) {
  const about = isFamilyManaged(p) ? familyVoice(p.gender).errors : null;
  if (part === 0) {
    if (!p.firstName?.trim()) return { field: 'firstName', text: about?.firstName ?? 'أدخل اسمك الأول.' } as const;
    if (!p.lastName?.trim()) return { field: 'lastName', text: about?.lastName ?? 'أدخل اسم العائلة.' } as const;
    return null;
  }
  if (part === genderPart) return p.gender ? null : { field: 'gender', text: about?.gender ?? 'اختر لإكمال ملفك.' } as const;
  if (part === relationPart) {
    if (!about) return null;
    if (!p.familyRelation) return { field: 'familyRelation', text: about.relation } as const;
    return p.familyAttestation === familyAttestationVersion ? null : { field: 'familyAttestation', text: about.attestation } as const;
  }
  if (!p.displayName.trim()) return { field: 'displayName', text: about?.displayName ?? 'وش الاسم اللي تحب يظهر في ملفك؟' } as const;
  return null;
}

type StartViewTransition = (update: () => void) => { finished: Promise<void> };
export function viewTransitionStarter(): StartViewTransition | null {
  if (typeof document === 'undefined') return null;
  const start = (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition;
  return typeof start === 'function' ? start.bind(document) : null;
}

/** Moves focus to a step's heading after the frame that shows it, so focusing
 *  never forces a style and layout pass inside the transition's update. */
export function focusAfterFrame(target: HTMLElement | null | undefined) {
  if (!target) return;
  requestAnimationFrame(() => { if (target.isConnected) target.focus({ preventScroll: true }); });
}

/** True when the member (or the device) asked for reduced motion. */
export function prefersReducedMotion() {
  return typeof document !== 'undefined' && (document.documentElement.dataset.nfMotion === 'reduced'
    || (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches));
}

/** Validates one registration topic part using the existing field rules. */
export function signupSlideError(chapter: Chapter, index: number, p: Answers, required: boolean, sensitive: boolean, publication = false): string | null {
  if(chapter==='identity') {
    const about = isFamilyManaged(p) ? familyVoice(p.gender).errors : null;
    if(index===0 || index===publicNamePart || index===genderPart || index===relationPart)return identityIssue(p,index)?.text ?? null;
    if(index===1){const age=ageFromBirthday(p.birthDate??'');return age===null||age<18||age>110?'أدخل تاريخ ميلاد صحيحًا. التسجيل من عمر ١٨ عامًا.':null;}
    if(index===2){
      if(!p.city.trim())return about?.city ?? 'اختر مدينة إقامتك.';
      return p.marriageBasics?.nationality ? null : about?.nationality ?? 'اختر جنسيتك.';
    }
    const b=p.marriageBasics??{};
    if(b.maritalStatus==='married'&&p.gender!=='man')return 'هذا المسار لا يتيح البحث عن زواج لحساب امرأة متزوجة حاليًا.';
    if(b.currentWives===4)return 'لا يدعم وُدَين البحث عن زواج إضافي مع وجود أربع زوجات حاليًا.';
    return !b.maritalStatus||(familyContext(p.gender,b).askWifeCount&&!b.currentWives)?'أكمل حالتك الاجتماعية الحالية.':null;
  }
  if(chapter==='story') {
    if(index===0)return !p.profession.trim()?'اختر مجال عملك أو وضعك المهني.':required&&!p.education?.trim()?'اختر مؤهلك الدراسي.':null;
    if(index===1)return p.bio.trim()?null:'جملة قصيرة عنك تكفي.';
    if(index===2)return required&&profilePrompts.some(prompt=>!p[prompt.key]?.trim())?'أكمل اللمحات الثلاث؛ جملة قصيرة لكل منها تكفي.':null;
    return required&&!p.marriageIntent?.trim()?'اختر ما يعبّر عن استعدادك.':null;
  }
  if(index>=10)return [index,...(detailStep(index)?.also?.map(item=>item.id)??[])].map(id=>detailStepError(id,p,required,sensitive)).find(Boolean)??null;
  if(index===0)return required&&(!sensitive||!publication)?'راجع ووافق على معالجة التفاصيل الحساسة وعرضها لإكمال التسجيل.':null;
  const b=p.marriageBasics??{};
  if(index===1){
    if(required&&(b.heightCm===undefined||b.weightKg===undefined))return 'أدخل طولك ووزنك.';
    if(b.heightCm!==undefined&&(!Number.isInteger(b.heightCm)||b.heightCm<120||b.heightCm>230))return 'أدخل طولًا من ١٢٠ إلى ٢٣٠ سم.';
    if(b.weightKg!==undefined&&(!Number.isInteger(b.weightKg)||b.weightKg<35||b.weightKg>250))return 'أدخل وزنًا من ٣٥ إلى ٢٥٠ كجم.';
    if(sensitive&&!b.skinTone)return 'اختر درجة البشرة الأقرب لك.';
    if(required&&p.gender==='woman'&&(!b.dressStyle||!b.dressFlexibility||b.dressFlexibility==='prefer_not_to_say'))return 'اختاري لباسك الحالي وموقفك من تغييره.';
  }
  if(index===3&&required&&sensitive&&b.tribalBackground!=='tribal'&&b.tribalBackground!=='non_tribal')return 'اختر خلفيتك القبلية.';
  if(index===5&&b.maritalStatus==='married'&&p.gender!=='man')return 'هذا المسار لا يتيح البحث عن زواج لحساب امرأة متزوجة حاليًا.';
  if(index===5&&b.currentWives===4)return 'لا يدعم وُدَين البحث عن زواج إضافي مع وجود أربع زوجات حاليًا.';
  if(!required)return null;
  if (index === 2) {
    if (!b.spokenLanguages?.length) return 'اختر لغة واحدة على الأقل تتحدثها.';
    if (!b.preferredLanguage || !b.spokenLanguages.includes(b.preferredLanguage)) return 'اختر لغة التواصل المفضّلة من اللغات التي تتحدثها.';
    if (!b.languageOpenness) return 'حدّد ما يناسبك إذا اختلفت لغتكما.';
  }
  if(index===3&&!b.nationality)return 'اختر جنسيتك.';
  if(index===4&&(!b.marriageTimeline||!b.meetingPreference))return 'حدّد توقيت إتمام الزواج وطريقة اللقاء.';
  if(index===5&&(!b.maritalStatus||!b.polygynyPreference||(familyContext(p.gender,b).askWifeCount&&!b.currentWives)))return 'أكمل وضعك الحالي وموقفك من التعدد.';
  if(index===6&&b.childrenCount===undefined)return 'اختر عدد أبنائك، أو اختر «دون أبناء».';
  if(index===6&&!b.smoking)return 'حدّد ما يصف عاداتك.';
  return null;
}

/** Validates one details question with the same rules as its topic, limited to that question. */
function detailStepError(id: number, p: Answers, required: boolean, sensitive: boolean): string | null {
  const b=p.marriageBasics??{};
  switch(id){
    case 10:
      if(required&&(b.heightCm===undefined||b.weightKg===undefined))return 'أدخل طولك ووزنك.';
      if(b.heightCm!==undefined&&(!Number.isInteger(b.heightCm)||b.heightCm<120||b.heightCm>230))return 'أدخل طولًا من ١٢٠ إلى ٢٣٠ سم.';
      if(b.weightKg!==undefined&&(!Number.isInteger(b.weightKg)||b.weightKg<35||b.weightKg>250))return 'أدخل وزنًا من ٣٥ إلى ٢٥٠ كجم.';
      return null;
    case 11: return sensitive&&!b.skinTone?'اختر درجة البشرة الأقرب لك.':null;
    case 12: return required&&p.gender==='woman'&&(!b.dressStyle||!b.dressFlexibility||b.dressFlexibility==='prefer_not_to_say')?'اختاري لباسك الحالي وموقفك من تغييره.':null;
    case 31: return required&&sensitive&&b.tribalBackground!=='tribal'&&b.tribalBackground!=='non_tribal'?'اختر خلفيتك القبلية.':null;
    case 20:
      if(!required)return null;
      if(!b.spokenLanguages?.length)return 'اختر لغة واحدة على الأقل تتحدثها.';
      return !b.preferredLanguage||!b.spokenLanguages.includes(b.preferredLanguage)?'اختر لغة التواصل المفضّلة من اللغات التي تتحدثها.':null;
    case 21: return required&&!b.languageOpenness?'حدّد ما يناسبك إذا اختلفت لغتكما.':null;
    case 30: return required&&!b.nationality?'اختر جنسيتك.':null;
    case 40: return required&&!b.marriageTimeline?(p.gender==='woman'?'حدّدي متى تتمنين يتم الزواج.':'حدّد متى تتمنى يتم الزواج.'):null;
    case 41: return required&&!b.meetingPreference?'حدّد كيف تفضّل ترتيب اللقاء.':null;
    case 50:
      if(b.maritalStatus==='married'&&p.gender!=='man')return 'هذا المسار لا يتيح البحث عن زواج لحساب امرأة متزوجة حاليًا.';
      if(b.currentWives===4)return 'لا يدعم وُدَين البحث عن زواج إضافي مع وجود أربع زوجات حاليًا.';
      return required&&(!b.maritalStatus||(familyContext(p.gender,b).askWifeCount&&!b.currentWives))?'أكمل حالتك الاجتماعية الحالية.':null;
    case 51: return required&&!b.polygynyPreference?'حدّد موقفك من التعدد.':null;
    case 60: return required&&b.childrenCount===undefined?'اختر عدد أبنائك، أو اختر «دون أبناء».':null;
    case 61: return required&&!b.smoking?'حدّد ما يصف عاداتك.':null;
    case 62: return required&&!b.hobbies?.length?(p.gender==='woman'?'أضيفي هواية واحدة على الأقل.':'أضف هواية واحدة على الأقل.'):null;
    default: return null;
  }
}

type Props={ onProgress?: (index:number, total:number, ready:boolean) => void; privateNotes?: WritingNotes; nextStep?:string; optionalPublication?:boolean; trackingOwner?:string; chapter: Chapter; answers: Answers; update:(value:Partial<Answers>)=>void; gender:(value:'man'|'woman')=>void; consents:SignupConsents; consent:(kind:'sensitiveProfile'|'sensitivePublication',value:boolean)=>void; required:boolean; reviewing?:boolean; familyEntry?:boolean };
export const SignupBasicsSlides=forwardRef<SignupSlidesHandle,Props>(function SignupBasicsSlides({onProgress,privateNotes,nextStep,optionalPublication=false,trackingOwner,chapter,answers:p,update,gender,consents,consent,required,reviewing=false,familyEntry=false},ref){
  const publicationReady = optionalPublication || consents.sensitivePublication;
  const consentMissing = required && (!consents.sensitiveProfile || !publicationReady);
  // Keep the questions shown on entering a section stable while the member answers.
  const [entryAnswers, setEntryAnswers] = useState(p);
  const missingDetails = chapter === 'details' ? remainingDetailFields(entryAnswers, consents.sensitiveProfile) : undefined;
  const [allDetails, setAllDetails] = useState(!required || reviewing && !missingDetails?.length);
  const remaining = allDetails ? undefined : missingDetails;
  const partError = (id: number, answers: Answers = p) => signupSlideError(chapter, id, answers, required, consents.sensitiveProfile, publicationReady);
  const knownSlide = (slide:number) => !reviewing && (chapter === 'identity' || chapter === 'story' && required) &&
    !partError(slide, entryAnswers);
  const remainingStory = chapter === 'story' && required && !reviewing ? storyPages.filter(page => page.some(id => !knownSlide(id))) : [];
  // The relative's path adds one step; every later question is about the person being registered.
  const voice = isFamilyManaged(p) ? familyVoice(p.gender) : null;
  let pages = chapter === 'identity' ? (voice ? familyIdentityPages : identityPages) : remainingStory.length ? remainingStory : storyPages;
  if (chapter === 'details') {
    const sensitiveStep = (key: DetailQuestion) => ['skinTone','tribal','religiousAffiliation','prayerPractice'].includes(key);
    const ids = (remaining ? detailSteps.filter(step => remaining.some(item => step.fields.includes(item.field)))
      : detailSteps.filter(step => (consents.sensitiveProfile || !sensitiveStep(step.key)) && (step.key !== 'dress' || p.gender === 'woman')))
      .map(step => step.id);
    pages = (ids.length ? ids : [0]).map(id => [id]);
  }
  const [index,setIndex]=useState(()=>{
    // Saved answers reopen at the first unfinished slide, without losing anything.
    if(chapter==='details'||reviewing)return 0;
    const first=pages.findIndex(page=>page.some(id=>partError(id)));
    return Math.max(0,first);
  });
  const [error,setError]=useState<string|null>(null);
  // The privacy screen stays its own step: agreeing and continuing pushes to the first question.
  const [privacyFirst] = useState(() => chapter === 'details' && consentMissing);
  const [privacyOpen, setPrivacyOpen] = useState(privacyFirst);
  const [direction,setDirection]=useState<'next'|'back'>('next');
  const [interacted,setInteracted]=useState(false);
  const [generatedDraft,setGeneratedDraft]=useState(false);
  const rewriteVersion=useRef(0);
  const heading=useRef<HTMLHeadingElement>(null);
  const container=useRef<HTMLDivElement>(null);
  const errorNotice=useRef<HTMLParagraphElement>(null);
  const previous=useRef(index);
  const page = pages[index] ?? pages.at(-1) ?? [0];
  const unresolvedParts = page.filter(id => !knownSlide(id) || partError(id));
  const visibleParts = unresolvedParts.length ? unresolvedParts : page;
  const visibleIndex = visibleParts[0];
  const question = chapter === 'details' ? detailStep(visibleIndex) : undefined;
  // Details keep their topic number for the layout; each question carries its own id.
  const topicIndex = question ? Math.floor(question.id / 10) : visibleIndex;
  const nameScreen = chapter === 'identity' && visibleParts.every(id => id === 0 || id === publicNamePart);
  const genderScreen = chapter === 'identity' && visibleIndex === genderPart;
  const relationScreen = chapter === 'identity' && visibleIndex === relationPart;
  // Every registration slide pushes like a native navigation stack.
  const nativePush = true;
  // With View Transitions the whole step pushes; the per-step reveal would animate it twice.
  const pushes = nativePush && viewTransitionStarter() !== null;
  const scene = nameScreen || genderScreen || relationScreen;
  const officialName = nameScreen && visibleParts.includes(0);
  const bothNames = officialName && visibleParts.includes(publicNamePart);
  const invalidNameField = scene && error ? identityIssue(p, visibleParts.find(id => identityIssue(p,id)) ?? visibleIndex)?.field : undefined;
  const nameField = invalidNameField === 'familyRelation' || invalidNameField === 'familyAttestation' ? undefined : invalidNameField;
  const shows = (id: number) => visibleParts.includes(id);
  const grouped = visibleParts.length > 1 && !nameScreen;
  useEffect(()=>{if(trackingOwner&&chapter==='identity'&&visibleIndex===3) launchEvent('reached','eligibility',trackingOwner);},[trackingOwner,chapter,visibleIndex]);
  const last = index === pages.length - 1;
  const invalidPart = page.find(id => partError(id));
  const slideIssue = invalidPart !== undefined ? partError(invalidPart) : null;
  function move(next:number){
    push(next > index ? 'next' : 'back', () => setIndex(next));
  }
  function push(dir:'next'|'back', change:()=>void){
    const apply = () => { setDirection(dir); setError(null); setInteracted(false); change(); };
    const root = document.documentElement;
    const start = nativePush && !prefersReducedMotion() ? viewTransitionStarter() : null;
    // Identity steps push like a native navigation stack; other chapters keep their reveal.
    if (start) {
      root.dataset.wdNav = dir;
      const transition = start(() => flushSync(apply));
      void transition.finished.catch(() => undefined).finally(() => { if (root.dataset.wdNav === dir) delete root.dataset.wdNav; });
    } else apply();
  }
  const reportProgress = useRef(onProgress);
  reportProgress.current = onProgress;
  // Layout effect: the header updates in the same frame as the step, with no flash of the old meter.
  const stepReady = !slideIssue;
  // The details consent screen sits before the numbered steps, so it reports no count of its own.
  const beforeNumberedDetails = chapter === 'details' && index === 0 && (privacyOpen || consentMissing);
  const countedIndex = beforeNumberedDetails ? 0 : index, countedTotal = beforeNumberedDetails ? 1 : pages.length;
  useLayoutEffect(() => { reportProgress.current?.(countedIndex, countedTotal, stepReady); }, [countedIndex, countedTotal, stepReady]);
  function advance(): boolean {
      if (chapter === 'details' && consentMissing) {
        setError(!consents.sensitiveProfile ? 'وافق على معالجة التفاصيل الحساسة للمتابعة.' : 'وافق على عرض التفاصيل الحساسة لإكمال التسجيل.');
        return true;
      }
      if (chapter === 'details' && index === 0 && privacyOpen) { push('next', () => setPrivacyOpen(false)); return true; }
      if(slideIssue){if(trackingOwner)launchEvent('error', chapter==='identity'&&visibleIndex===3?'eligibility':chapter,trackingOwner);if(nativePush)haptic('warning');setError(slideIssue);return true;}
      if(trackingOwner&&chapter==='identity'&&visibleIndex===3)launchEvent('completed','eligibility',trackingOwner);
      if(chapter==='story'&&visibleIndex===0){const bio=generatedBio(p);if(!p.bio.trim() && bio){update({bio});setGeneratedDraft(true);}}if(last)return false;
      const next = pages.findIndex((page, at) => at > index && page.some(id => !knownSlide(id) || partError(id)));
      if(next < 0)return false;
      move(next);return true;
  }
  const latestAdvance = useRef(advance);
  latestAdvance.current = advance;
  const genderTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(genderTimer.current), []);
  function pickGender(value: 'man' | 'woman') {
    setError(null); setInteracted(true);
    if (p.gender !== value) haptic('selection');
    gender(value);
    // Let the choice land visibly, then move on; a second tap only changes the choice.
    window.clearTimeout(genderTimer.current);
    genderTimer.current = window.setTimeout(() => latestAdvance.current(), prefersReducedMotion() ? 120 : 380);
  }
  function startFamily() {
    window.clearTimeout(genderTimer.current); haptic('selection');
    push('next', () => update({ familyManaged: true, gender: '' }));
  }
  function leaveFamily() {
    window.clearTimeout(genderTimer.current); haptic('selection');
    push('back', () => update({ familyManaged: undefined, familyRelation: undefined, familyAttestation: undefined, gender: '' }));
  }
  useImperativeHandle(ref,()=>({
    advance,
    back(){if(index===0&&privacyFirst&&!privacyOpen){push('back',()=>setPrivacyOpen(true));return true;}if(index===0&&genderScreen&&voice&&!p.familyRelation){leaveFamily();return true;}if(index===0)return false;window.clearTimeout(genderTimer.current);move(index-1);return true;},
  }));
  useEffect(()=>{if(error&&!slideIssue&&!(chapter==='details'&&consentMissing))setError(null);},[error,slideIssue,chapter,consentMissing]);
  useLayoutEffect(()=>{
    if (error && (grouped || nameScreen)) errorNotice.current?.scrollIntoView({block:'nearest',behavior:'instant'});
  },[error,grouped,nameScreen]);
  useEffect(()=>{if(chapter!=='story'||!p.profession.trim())return;if(p.bio.trim())return;const bio=generatedBio(p);if(bio){update({bio});setGeneratedDraft(true);}},[chapter]);
  useLayoutEffect(()=>{
    if(previous.current===index)return;
    previous.current=index;
    focusAfterFrame(heading.current);
    const content = container.current?.closest<HTMLElement>('[data-nf-intake-scroll]');
    if (content) content.scrollTo({top:0,behavior:'instant'});
    else window.scrollTo({top:0,behavior:'instant'});
  },[index]);
  const draftReady = generatedDraft && shows(1);
  const showingPrivacy = chapter === 'details' && index === 0 && (privacyOpen || consentMissing);
  const detailsComplete = chapter === 'details' && visibleIndex === 0 && !showingPrivacy;
  const familyTitles = voice && [voice.nameTitle, voice.birthdayTitle, voice.cityTitle, voice.statusTitle, voice.publicNameTitle, voice.genderTitle, voice.relationTitle];
  const title=chapter==='identity'?(grouped?voice?.ageAndCityTitle??'عمرك وإقامتك':(familyTitles||identityTitles)[visibleIndex])
    :chapter==='story'?(grouped?'نبذتك واستعدادك للزواج':draftReady?'راجع نبذتك.':storyTitles[visibleIndex])
    :showingPrivacy?'خصوصية التفاصيل':detailsComplete||!question?'اكتملت تفاصيلك الأساسية':detailTitle(question.key,p.gender);
  const count=pages.length;
  const basics=p.marriageBasics??{};
  const answer=(value:Partial<Answers>)=>{setError(null);setInteracted(true);update(value);};
  const rephraseBio=()=>{rewriteVersion.current+=1;answer({bio:generatedBio(p,rewriteVersion.current)});setGeneratedDraft(true);};
  const formalTiming = question?.key === 'marriageTimeline' && remaining?.some(item => item.field === 'marriageTimeline')
    ? dimensionsForVersion(p.assessmentVersion).find(topic => topic.id === 'marriage_timeline')?.options.find(option => option.code === p.surveyAnswers?.marriage_timeline)?.self
    : undefined;
  const consentHint = showingPrivacy
    ? (optionalPublication ? 'المعالجة مطلوبة للتسجيل، وعرض التفاصيل للأعضاء باختيارك.' : 'التسجيل يتطلب موافقتين منفصلتين للمعالجة والعرض.') : undefined;
  const subtitle = genderScreen ? voice?.genderSubtitle ?? 'حتى نخاطبك بصيغتك، ونعرض ملفك للطرف المناسب.'
    : relationScreen ? voice?.relationSubtitle
    : chapter === 'identity' && visibleIndex === 3 ? voice?.statusSubtitle ?? 'نسأل لنعرّفك على من يناسب وضعك. تظهر حالتك في ملفك.'
    : formalTiming ? `قلت للونا عن أول خطوة رسمية: «${formalTiming}». هنا الزواج نفسه، ويظهر في ملفك.`
    : detailsComplete ? 'تقدر تكمّل، أو تراجع اختياراتك وتضيف تفاصيل اختيارية.'
    : question && !showingPrivacy ? detailSubtitle(question.key,p.gender)
    : chapter === 'story' && shows(1) && !draftReady ? 'وش تحب يعرف عنك الطرف الآخر؟' : consentHint;
  const complete=interacted&&!slideIssue&&!showingPrivacy;
  // A painted scene opens the steps with room for it; the name and gender screens keep the emblem's join.
  const art: ChapterArtName | null = relationScreen ? (p.gender === 'man' ? 'family-men' : 'family-women')
    : chapter === 'identity' && !scene && (grouped || visibleIndex === 1 || visibleIndex === 2) ? 'residence'
    : chapter === 'identity' && visibleIndex === 3 ? 'status'
    : chapter === 'story' && !grouped && visibleIndex === 0 ? (p.gender === 'man' ? 'work-man' : 'work-woman')
    : chapter === 'story' && !grouped && visibleIndex === 2 && !draftReady ? 'bio'
    : null;
  const logo = <LogoHero size={bothNames ? 'large' : officialName ? 'hero' : genderScreen ? 'large' : nameScreen || relationScreen ? 'medium' : 'small'} lean={genderScreen ? p.gender : undefined}/>;
  const birthdayAge = chapter === 'identity' && shows(1) ? ageFromBirthday(p.birthDate ?? '') : null;
  const birthdayInvalid = Boolean(error) && invalidPart === 1;
  const publicAge = birthdayAge !== null && birthdayAge >= 18 && birthdayAge <= 110 ? birthdayAge : null;
  const birthdayParts = birthdayAge !== null && p.birthDate
    ? birthdayFormatter.formatToParts(new Date(`${p.birthDate}T12:00:00`)) : [];
  const shortcutCity = cityShortcuts.includes(p.city);
  const feedback = error && <p ref={errorNotice} id="wd-slide-error" className="wd-slide-error" role="alert">{error}</p>;
  const feedbackFor = (id: number) => grouped && invalidPart === id && feedback;
  return <section ref={container} className={nameScreen ? 'wd-signup-slides wd-name-screen' : 'wd-signup-slides'} aria-label="خطوات إعداد الملف" data-chapter={chapter} data-slide-index={topicIndex} data-question={showingPrivacy ? undefined : question?.key} data-topic={grouped || undefined} data-scene={genderScreen ? 'gender' : relationScreen ? 'relation' : undefined} data-family={voice ? '' : undefined} data-official={nameScreen || undefined} data-both={bothNames || undefined}>
    <MotionReveal key={`${chapter}:${index}`} className="wd-slide-content" data-complete={complete || undefined}
      axis="x" distance={pushes ? 0 : (direction === 'next' ? -1 : 1) * (nameScreen ? 56 : 16)}
      fromOpacity={pushes ? 1 : nameScreen ? 0.7 : 0.84} duration={pushes ? 1 : nameScreen ? 310 : 270}>
      <div className="wd-slide-heading">
        {art ? <ChapterArt name={art} compact={relationScreen} fallback={art === 'status' || art === 'work-woman' || art === 'work-man' ? undefined : logo}/> : logo}
        {voice && (genderScreen || relationScreen) && <p className="wd-family-eyebrow"><UsersRound size={14} aria-hidden="true"/>حساب عائلي</p>}
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        <span className="wd-step-count" role="progressbar" aria-label="خطوات هذا القسم" aria-valuemin={1} aria-valuemax={count}
          aria-valuenow={index+1} aria-valuetext={`الخطوة ${arabicNumber(index+1)} من ${arabicNumber(count)}${complete?'، اكتملت الإجابة':''}`}>خطوة {arabicNumber(index+1)} من {arabicNumber(count)}</span>
        {subtitle && <p className="wd-slide-kicker">{subtitle}</p>}
        {officialName && <p className="wd-name-sub">{voice?.nameSub ?? 'هنا تبدأ رحلتك نحو شريك العمر.'}</p>}
      </div>
      <div className="wd-slide-body">
      {chapter==='story'&&draftReady&&<div className="wd-slide-draft-note" role="status"><div><strong>نبذة مقترحة من إجاباتك</strong></div></div>}
      {nameScreen && <>
        {officialName && <MemberNameFields group="official" answers={p} update={answer} required invalidField={nameField} feedback={feedback} note={voice?.privateNamesNote}/>}
        {visibleParts.includes(publicNamePart) && <div className="wd-public-name">
          {bothNames && <p className="wd-public-name-label">{voice?.publicNameTitle ?? 'وش تحب نناديك؟'}</p>}
          <MemberNameFields group="public" answers={p} update={answer} required invalidField={nameField} feedback={feedback} note={voice?.publicNameNote}/>
        </div>}
      </>}
      {genderScreen && <>
        <fieldset className="wd-gender-pair" data-chosen={p.gender || undefined} aria-describedby={invalidNameField === 'gender' ? 'wd-slide-error' : undefined}>
          <legend className="wd-visually-hidden">{identityTitles[genderPart]}</legend>
          {/* Same order as the question «أنت رجل أو امرأة؟»: in RTL the man sits on the right. */}
          {(['man', 'woman'] as const).map(value => <button type="button" key={value} data-gender={value}
            aria-pressed={p.gender === value} onClick={() => pickGender(value)}>
            <img src={value === 'woman' ? '/brand/registration/portrait-woman.webp' : '/brand/registration/portrait-man.webp'} alt=""
              width="240" height="280" draggable={false}/>
            <span className="wd-gender-label">{voice ? (value === 'woman' ? 'امرأة من أهلي' : 'رجل من أهلي') : value === 'woman' ? 'امرأة' : 'رجل'}</span>
            <span className="wd-gender-check" aria-hidden="true"><Check size={14}/></span>
          </button>)}
        </fieldset>
        {invalidNameField === 'gender' && feedback}
        {/* A quieter third choice under the two cards: a relative registering for a family member. */}
        {voice ? <button type="button" className="wd-family-leave" onClick={leaveFamily}>أسجّل لنفسي</button>
          : familyEntry && required && !reviewing && <div className="wd-family-entry-wrap">
            <span>أو</span>
            <button type="button" className="wd-family-entry" onClick={startFamily}>
              <i aria-hidden="true"><UsersRound size={20}/></i>
              <span><strong>وليّ أمر أو أحد الأهل؟</strong><small>سجّل لابنك أو ابنتك أو أحد أقاربك.</small></span>
              <ChevronLeft size={18} aria-hidden="true"/>
            </button>
          </div>}
      </>}
      {relationScreen && voice && <>
        <div className="wd-family-relations" role="radiogroup" aria-label={voice.relationTitle} aria-describedby={invalidNameField === 'familyRelation' ? 'wd-slide-error' : undefined}>
          {familyRelationChoices(p.gender === 'woman' ? 'woman' : 'man').map(choice => <button type="button" key={choice.value} role="radio"
            aria-checked={p.familyRelation === choice.value} data-relation={choice.value}
            onClick={() => { if (p.familyRelation !== choice.value) haptic('selection'); answer({ familyRelation: choice.value }); }}>
            <span>{choice.label}</span><i aria-hidden="true"><Check size={14}/></i>
          </button>)}
        </div>
        {invalidNameField === 'familyRelation' && feedback}
        <label className="wd-family-attest" data-checked={p.familyAttestation === familyAttestationVersion || undefined}>
          <input type="checkbox" data-field="familyAttestation" checked={p.familyAttestation === familyAttestationVersion}
            aria-invalid={invalidNameField === 'familyAttestation' || undefined} aria-describedby={invalidNameField === 'familyAttestation' ? 'wd-slide-error' : undefined}
            onChange={event => { haptic('selection'); answer({ familyAttestation: event.target.checked ? familyAttestationVersion : undefined }); }}/>
          <span><strong>{voice.attestation}</strong><small>{voice.attestationDetail}</small></span>
          <i aria-hidden="true"><Check size={14}/></i>
        </label>
        {invalidNameField === 'familyAttestation' && feedback}
      </>}
      {chapter==='identity'&&shows(1)&&<>
        <div className="wd-birthday-field">
          <label htmlFor="wd-birthday">تاريخ الميلاد · ميلادي</label>
          <div className="wd-birthday-control">
            <input id="wd-birthday" data-field="birthDate" type="date" dir="ltr" lang="ar-SA-u-ca-gregory-nu-arab" autoComplete="bday" value={p.birthDate??''} min="1900-01-01" max={latestAdultBirthday()} required aria-invalid={birthdayInvalid || undefined} aria-describedby={birthdayInvalid ? 'wd-birthday-private wd-slide-error' : 'wd-birthday-private'} onChange={e=>{const birthDate=e.target.value,age=ageFromBirthday(birthDate);answer({birthDate,age:age===null?'':String(age)});}}/>
            <span className="wd-birthday-parts" aria-hidden="true" data-filled={birthdayParts.length > 0 || undefined}>
              {birthdayParts.length ? Object.entries(birthdayPartLabels).map(([part, label]) => <span key={part}><small>{label}</small><strong>{birthdayParts.find(item => item.type === part)?.value || '—'}</strong></span>)
                : <span className="wd-birthday-empty">{voice?.birthdayEmpty ?? 'اختر تاريخ ميلادك'}</span>}
              <CalendarDays size={18}/>
            </span>
          </div>
          {feedbackFor(1)}
          <output id="wd-birthday-private" className="wd-public-age" htmlFor="wd-birthday" aria-live="polite" aria-atomic="true" data-ready={publicAge !== null || undefined}>
            {publicAge === null ? voice?.birthdayPrivate ?? 'يظهر عمرك للأعضاء المؤهلين، وتاريخ ميلادك يبقى خاصًا.'
              : <><Eye size={15} aria-hidden="true"/><span key={publicAge}>{voice?.inProfile ?? 'في ملفك'}: <strong><bdi>{p.displayName.trim() || (voice?.publicNamePlaceholder ?? 'اسمك المستعار')}</bdi>، {arabicNumber(publicAge)} عامًا</strong>. {voice?.birthdayStays ?? 'تاريخ ميلادك يبقى خاصًا.'}</span></>}
          </output>
        </div>
      </>}
      {chapter==='identity'&&shows(2)&&<>{grouped && <h2 className="wd-topic-heading">{voice?.cityTitle ?? 'مدينة إقامتك وجنسيتك'}</h2>}
        <div className="wd-slide-shortcuts" role="group" aria-label="اختيارات سريعة للمدينة">{cityShortcuts.map(city=><MotionPressButton type="button" key={city} aria-pressed={p.city===city} onClick={()=>answer({city})}><MapPin size={16}/>{city}{p.city===city&&<Check size={14}/>}</MotionPressButton>)}</div>
        <div className="wd-slide-picker-group">
          <SheetChoiceSelect label="مدينة أخرى" sheetTitle="مدينة الإقامة" value={shortcutCity ? '' : p.city} options={cityOptions} onChange={city=>answer({city})} placeholder="اختر" required={!shortcutCity}/>
          <SheetChoiceSelect label={voice?.nationalityLabel ?? 'ما جنسيتك؟'} value={basics.nationality ?? ''} options={nationalityChoicesFor(p.gender)} onChange={nationality=>answer({marriageBasics:{...basics,nationality}})} placeholder="اختر الجنسية" required/>
        </div>
        {feedbackFor(2)}
      </>}
      {chapter==='identity'&&visibleIndex===3&&<MarriageBasicsFields eligibilityOnly activeSection="الزواج والتعدد" required value={basics} gender={p.gender} sensitiveAllowed={false} onChange={marriageBasics=>answer({marriageBasics})}/>}
      {chapter==='story'&&visibleIndex===0&&<div className="wd-slide-picker-group">
        {(reviewing || !entryAnswers.profession.trim() || knownSlide(0)) && <div className="wd-career-field">
          <SheetChoiceSelect label="مجال العمل أو الوضع المهني" value={p.profession} options={professionOptions} onChange={profession=>answer({profession})} required/>
          {!p.profession && <div className="nf-choice-shortcuts" role="group" aria-label="خيارات سريعة للعمل">
            {professionShortcuts.map(profession => <button key={profession.value} type="button" onClick={()=>answer({profession:profession.value})}>{profession.label}</button>)}
          </div>}
        </div>}
        {(reviewing || !entryAnswers.education?.trim() || knownSlide(0)) && <div className="wd-career-field">
          <SheetChoiceSelect label="المؤهل الدراسي" value={p.education??''} options={educationOptions} onChange={education=>answer({education})} required={required}/>
          {!p.education && <div className="nf-choice-shortcuts" role="group" aria-label="خيارات سريعة للدراسة">
            {educationShortcuts.map(education => <button key={education.value} type="button" onClick={()=>answer({education:education.value})}>{education.label}</button>)}
          </div>}
        </div>}
      </div>}
      {chapter==='story'&&shows(1)&&<>{feedbackFor(1)}{[generatedBio(p),generatedBio(p,1)].includes(p.bio) && <button type="button" className="wd-slide-rephrase" onClick={rephraseBio}><Pencil size={14} aria-hidden="true"/>إعادة الصياغة</button>}<label>نبذة عنك<textarea data-field="bio" value={p.bio} maxLength={1200} rows={3} required placeholder="بعيدًا عن العمل، أحب…" onChange={e=>answer({bio:e.target.value})}/></label><PrivateWritingNotes quotes={privateNotes?.bio} value={p.bio} limit={1200} onAdd={bio => answer({bio})}/></>}
      {chapter==='story'&&visibleIndex===2&&<ProfilePromptFields privateQuotes={privateNotes?.lookingFor} remainingOnly={required && !reviewing} answers={p} update={answer} required={required}/>}
      {chapter==='story'&&shows(3)&&<>{grouped && <h2 className="wd-topic-heading">استعدادك للزواج</h2>}
        {feedbackFor(3)}
        <div className="wd-slide-options">{['مستعد للخطوة الرسمية عند التوافق','أبحث عن توافق قبل تحديد الموعد','تعارف جاد يهدف إلى الزواج'].map(value=><MotionPressButton type="button" key={value} aria-pressed={p.marriageIntent===value} onClick={()=>answer({marriageIntent:value})}><span>{value==='تعارف جاد يهدف إلى الزواج'?'أبحث عن زواج جاد':value}</span>{p.marriageIntent===value&&<Check size={17}/>}</MotionPressButton>)}</div>
      </>}
      {chapter === 'details' && index === 0 && <>
        {showingPrivacy && <p className="wd-privacy-fields">درجة البشرة مطلوبة في خطوة المظهر. المذهب والخلفية القبلية تفاصيل اختيارية.</p>}
        {(showingPrivacy || !required) && <ConsentGate kind="sensitiveProfile" required={required} checked={consents.sensitiveProfile} change={v=>{setError(null);setInteracted(true);consent('sensitiveProfile',v);setEntryAnswers(p);}} compact/>}
        {(showingPrivacy || !required) && consents.sensitiveProfile && <ConsentChoice kind="sensitivePublication" required={required && !optionalPublication} checked={consents.sensitivePublication} change={v=>{setError(null);setInteracted(true);consent('sensitivePublication',v);}}/>}
        {required && optionalPublication && consents.sensitiveProfile && <details className="nf-intake-draft-help"><summary>عرض التفاصيل للأعضاء</summary><ConsentChoice kind="sensitivePublication" checked={consents.sensitivePublication} change={v=>consent('sensitivePublication',v)}/></details>}
        {(showingPrivacy || detailsComplete) && required && (!reviewing || Boolean(missingDetails?.length)) && consents.sensitiveProfile && <details className="nf-intake-draft-help"><summary>تعديل التفاصيل المحفوظة وإضافة الاختياري</summary>
          <p>{reviewing ? 'تقدر تعدّل أي إجابة قبل الإرسال.' : 'تقدر ترجع لها في المراجعة الأخيرة.'}</p>
          <button type="button" className="nf-intake-policy" aria-pressed={allDetails} onClick={()=>setAllDetails(!allDetails)}>{allDetails?'عرض الأسئلة المتبقية فقط':'عرض كل تفاصيل الملف'}</button>
        </details>}
      </>}
      {question?.key === 'meetingPreference' && !basics.meetingPreference && nextStep && /(?:مقابل|نتقابل|أقابل|اقابل|لقاء|نلتقي|ألتقي|التقي|الشوفة|النظرة الشرعية)/u.test(nextStep) &&
        <details className="nf-intake-draft-help"><summary>عن اللقاء، قلت للونا</summary><p dir="auto">{nextStep}</p></details>}
      {chapter==='details'&&!showingPrivacy&&question&&<MarriageBasicsFields lunaAnswers={p.surveyAnswers} question={question.also?[question.key,...question.also.map(item=>item.key)]:question.key} fields={remaining?.filter(item=>item.slide===topicIndex).map(item=>item.field)} activeSection={details[topicIndex-1]} required={required} skinRequired={consents.sensitiveProfile} value={basics} gender={p.gender} sensitiveAllowed={consents.sensitiveProfile} onChange={marriageBasics=>answer({marriageBasics})}/>}
              {chapter==='details' && index===0 && question && !showingPrivacy && required && (!reviewing || Boolean(missingDetails?.length)) && consents.sensitiveProfile && <details className="nf-intake-draft-help"><summary>تعديل التفاصيل المحفوظة وإضافة الاختياري</summary>
          <p>{reviewing ? 'تقدر تعدّل أي إجابة قبل الإرسال.' : 'تقدر ترجع لها في المراجعة الأخيرة.'}</p>
          <button type="button" className="nf-intake-policy" aria-pressed={allDetails} onClick={()=>setAllDetails(!allDetails)}>{allDetails?'عرض الأسئلة المتبقية فقط':'عرض كل تفاصيل الملف'}</button>
        </details>}
      </div>
    </MotionReveal>
    {!grouped && !scene && feedback}
  </section>;
});
