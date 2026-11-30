import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { criterionLabels, requiredPartnerCriteria, validPartnerCriteria, type MarriageBasics, type PartnerCriteria } from '../compatibility/marriage';
import { feedback as haptic } from '../feedback/haptics';
import { LogoHero, logoStepPassed } from './LogoHero';
import { LockKeyhole } from '../BrandIcons';
import { PartnerCriteriaFields } from './MarriageFields';
import { prefersReducedMotion, viewTransitionStarter, type SignupSlidesHandle } from './SignupBasicsSlides';
import { arabicNumber } from './draft';

type Criterion = keyof PartnerCriteria;
/** The order members meet the criteria in: the same order as the criteria page. */
const order: Criterion[] = ['sharedLanguage','education','profession','height','weight','skinTone','dressStyle','dressFlexibility','tribalBackground','nationality','maritalStatus','children','smoking'];
const sensitiveCriteria: Criterion[] = ['skinTone','tribalBackground'];
const dressCriteria: Criterion[] = ['dressStyle','dressFlexibility'];

function criterionTitle(key: Criterion, gender?: string) {
  const partner = gender === 'man' ? 'شريكتك' : 'شريكك';
  return ({
    sharedLanguage: 'هل تشترط لغة مشتركة؟',
    education: `وش المؤهل اللي تفضّله في ${partner}؟`,
    profession: `وش مجال العمل اللي يناسبك في ${partner}؟`,
    height: `كم الطول المناسب ل${partner}؟`,
    weight: `كم الوزن المناسب ل${partner}؟`,
    skinTone: 'وش لون البشرة اللي يناسبك؟',
    dressStyle: 'لباس شريكتك الحالي',
    dressFlexibility: 'انفتاحها على تغيير اللباس',
    tribalBackground: 'هل تقبل شريكًا قبليًا أو غير قبلي؟',
    nationality: 'وش الجنسيات اللي تقبلها؟',
    maritalStatus: 'وش الحالات الاجتماعية اللي تقبلها؟',
    children: `هل تقبل ${gender === 'man' ? 'شريكة عندها' : 'شريكًا عنده'} أبناء؟`,
    smoking: `هل تقبل ${gender === 'man' ? 'شريكة تدخّن' : 'شريكًا يدخّن'}؟`,
  } satisfies Record<Criterion, string>)[key];
}
const criterionNotes: Partial<Record<Criterion, string>> = {
  sharedLanguage: 'لغة واحدة على الأقل من اللغات التي تتحدثها.',
  education: 'اختر الأهمية، ثم المؤهلات التي تناسبك.',
  profession: 'اختر الأهمية، ثم المجالات التي تناسبك.',
  height: 'حدّد مدى يناسبك، أو اختر «لا يهمني».',
  weight: 'حدّد مدى يناسبك، أو اختر «لا يهمني».',
  skinTone: 'اختر الدرجات التي تناسبك، أو «لا يهمني».',
  dressStyle: 'كما هو الآن.',
  nationality: 'أي جنسية، أو جنسيات محددة، أو استثناء.',
  maritalStatus: 'اختر الحالات التي تناسبك.',
};

/** Same wording as the chapter check, limited to one criterion. */
export function criterionIssue(key: Criterion, value: PartnerCriteria, basics: MarriageBasics | undefined, required: boolean): string | null {
  const rule = value[key];
  if (!rule && required && requiredPartnerCriteria.some(item => item === key)) return `حدّد تفضيلك في «${criterionLabels[key]}».`;
  if (rule && !validPartnerCriteria({[key]: rule}, basics)) return key === 'sharedLanguage' && !basics?.spokenLanguages?.length
    ? 'أضف لغة تتحدثها في «تفاصيلك» أو اختر «لا يهمني» للغة المشتركة.'
    : `أكمل اختيارك في «${criterionLabels[key]}» أو اختر «لا يهمني».`;
  return null;
}

type Props = {
  value?: PartnerCriteria; basics?: MarriageBasics; gender?: string; sensitiveAllowed: boolean; required: boolean; reviewing: boolean;
  confirmedKeys: string[]; feedback?: { criterion?: Criterion; text: string } | null;
  onChange: (value: PartnerCriteria) => void;
  onProgress?: (index: number, total: number, ready: boolean) => void;
  /** An optional last screen (what the member is comfortable with in a partner's character). */
  extra?: { title: string; note?: string; node: ReactNode };
};

/** Partner criteria, one criterion per screen, pushing like the rest of registration. */
export const CriteriaSteps = forwardRef<SignupSlidesHandle, Props>(function CriteriaSteps(
  { value = {}, basics, gender, sensitiveAllowed, required, reviewing, confirmedKeys, feedback, onChange, onProgress, extra }, ref) {
  const applicable = order.filter(key => (sensitiveAllowed || !sensitiveCriteria.includes(key)) && (gender === 'man' || !dressCriteria.includes(key)));
  // Only unresolved criteria come back on the forward path, as on the criteria page.
  const [remaining] = useState(() => {
    const saved = new Set([...Object.keys(value).filter(key => validPartnerCriteria({[key]: value[key as Criterion]}, basics)), ...confirmedKeys]);
    return !required || reviewing ? applicable : applicable.filter(key => !saved.has(key) || !validPartnerCriteria({[key]: value[key]}, basics));
  });
  const [showAll, setShowAll] = useState(false);
  const keys = showAll ? applicable : remaining;
  // With nothing left to answer, one short screen confirms and offers a review.
  const steps: (Criterion | 'extra' | 'done')[] = [...(keys.length ? keys : ['done' as const]), ...(extra ? ['extra' as const] : [])];
  const [index, setIndex] = useState(0);
  const [issue, setIssue] = useState<{ criterion: Criterion; text: string } | null>(null);
  const step = steps[Math.min(index, steps.length - 1)];
  const container = useRef<HTMLElement>(null), heading = useRef<HTMLHeadingElement>(null), previous = useRef(index);

  function push(dir: 'next' | 'back', change: () => void) {
    const apply = () => { setIssue(null); change(); };
    if (dir === 'next') logoStepPassed();
    const start = prefersReducedMotion() ? null : viewTransitionStarter();
    if (!start) { apply(); return; }
    const root = document.documentElement;
    root.dataset.wdNav = dir;
    void start(() => flushSync(apply)).finished.catch(() => undefined).finally(() => { if (root.dataset.wdNav === dir) delete root.dataset.wdNav; });
  }
  const move = (next: number) => push(next > index ? 'next' : 'back', () => setIndex(next));

  // A chapter check that names a criterion brings its screen back.
  useEffect(() => {
    const criterion = feedback?.criterion;
    if (!criterion) return;
    let at = steps.indexOf(criterion);
    if (at < 0 && applicable.includes(criterion)) { setShowAll(true); at = applicable.indexOf(criterion); }
    if (at >= 0 && at !== index) setIndex(at);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback]);

  const shownFeedback = issue ?? (feedback?.criterion === step ? feedback : null);
  useLayoutEffect(() => {
    if (previous.current !== index) {
      previous.current = index;
      const scroller = container.current?.closest<HTMLElement>('[data-nf-intake-scroll]');
      if (scroller) scroller.scrollTo({top: 0, behavior: 'instant'}); else window.scrollTo({top: 0, behavior: 'instant'});
      if (!shownFeedback) heading.current?.focus({preventScroll: true});
    }
    if (shownFeedback) container.current?.querySelector<HTMLElement>(`[data-criterion="${shownFeedback.criterion}"]`)?.focus({preventScroll: true});
  }, [index, shownFeedback]);

  const reportProgress = useRef(onProgress);
  reportProgress.current = onProgress;
  const currentIssue = step !== 'extra' && step !== 'done' ? criterionIssue(step, value, basics, required) : null;
  useLayoutEffect(() => { reportProgress.current?.(index, steps.length, !currentIssue); }, [index, steps.length, currentIssue]);

  useImperativeHandle(ref, () => ({
    advance() {
      if (step !== 'extra' && step !== 'done' && currentIssue) { haptic('warning'); setIssue({ criterion: step, text: currentIssue }); return true; }
      if (index >= steps.length - 1) return false;
      move(index + 1); return true;
    },
    back() { if (index === 0) return false; move(index - 1); return true; },
  }));

  const unanswered = required ? requiredPartnerCriteria.filter(key => !value[key]?.mode) : [];
  function noPreference() {
    const next = { ...value };
    for (const key of unanswered) next[key] = { mode: 'any' };
    onChange(next);
    // Everything left now reads «لا يهمني»; go to the last screen so one tap finishes.
    const last = steps.length - 1;
    if (last > index) push('next', () => setIndex(last));
  }

  const title = step === 'extra' ? extra!.title : step === 'done' ? 'معاييرك محفوظة' : criterionTitle(step, gender);
  const note = step === 'extra' ? extra!.note : step === 'done' ? 'تقدر تكمّل، أو تراجع معاييرك وتعدّلها.' : criterionNotes[step];
  return <section ref={container} className="wd-signup-slides wd-criteria-steps" aria-label="معايير الشريك" data-chapter="criteria" data-question={step}>
    <div className="wd-slide-content">
      <div className="wd-slide-heading">
        <LogoHero size="small"/>
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {note && <p className="wd-slide-kicker">{note}</p>}
      </div>
      <div className="wd-slide-body">
        {step === 'extra' ? extra!.node : step !== 'done' && <PartnerCriteriaFields only={step} reviewing={reviewing} feedback={shownFeedback}
          confirmedKeys={confirmedKeys} required={required} value={value} sensitiveAllowed={sensitiveAllowed} gender={gender} basics={basics} onChange={onChange}/>}
        {index === 0 && <details className="nf-intake-draft-help wd-criteria-privacy"><summary><LockKeyhole size={14} aria-hidden="true"/><span>تفضيلاتك خاصة بك</span></summary>
          <p>ترشيحاتك تراعي شروطك الأساسية دائمًا. إذا قلّت عن ثلاثة، قد يظهر «ترشيح قريب» يختلف في تفضيل واحد. ويمكنك تصفّح بقية الملفات واختيار الطلبات التي تناسبك.</p>
        </details>}
        {step !== 'extra' && unanswered.length > 0 && <button type="button" className="f-link wd-criteria-skip" onClick={noPreference}>
          لا تفضيل لديّ في المعايير التي لم أجب عنها ({arabicNumber(unanswered.length)})</button>}
        {required && !reviewing && remaining.length < applicable.length && (step === 'done' || index === 0) &&
          <button type="button" className="f-link" aria-expanded={showAll} onClick={() => push('next', () => { setShowAll(!showAll); setIndex(0); })}>
            {showAll ? 'عرض المتبقي فقط' : 'مراجعة المعايير المحفوظة'}</button>}
      </div>
    </div>
  </section>;
});
