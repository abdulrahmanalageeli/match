import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { criterionLabels, requiredCriteriaFor, validPartnerCriteria, type MarriageBasics, type PartnerCriteria } from '../compatibility/marriage';
import { feedback as haptic } from '../feedback/haptics';
import { ChapterArt } from './ChapterArt';
import { LogoHero } from './LogoHero';
import { ChevronLeft, LockKeyhole } from '../BrandIcons';
import { PartnerCriteriaFields } from './MarriageFields';
import { prefersReducedMotion, viewTransitionStarter, focusAfterFrame, type SignupSlidesHandle } from './SignupBasicsSlides';

type Criterion = keyof PartnerCriteria;
/** The order members meet the criteria in: the same order as the criteria page. */
const order: Criterion[] = ['sharedLanguage','education','profession','height','weight','skinTone','dressStyle','dressFlexibility','tribalBackground','nationality','maritalStatus','children','smoking'];
const sensitiveCriteria: Criterion[] = ['skinTone','tribalBackground'];
const dressCriteria: Criterion[] = ['dressStyle','dressFlexibility'];

function criterionTitle(key: Criterion, gender?: string) {
  // Said to the member in their own gender, about a partner of the other.
  const man = gender !== 'woman';
  const partner = man ? 'شريكتك' : 'شريكك';
  const accept = man ? 'تقبل' : 'تقبلين';
  return ({
    sharedLanguage: man ? 'هل تشترط لغة مشتركة؟' : 'هل تشترطين لغة مشتركة؟',
    education: `وش المؤهل اللي ${man ? 'تفضّله' : 'تفضّلينه'} في ${partner}؟`,
    profession: `وش مجال العمل اللي يناسبك في ${partner}؟`,
    height: `كم الطول المناسب ل${partner}؟`,
    weight: `كم الوزن المناسب ل${partner}؟`,
    skinTone: 'وش لون البشرة اللي يناسبك؟',
    dressStyle: 'لباس شريكتك الحالي',
    dressFlexibility: 'انفتاحها على تغيير اللباس',
    tribalBackground: man ? 'هل تقبل شريكة قبلية أو غير قبلية؟' : 'هل تقبلين شريكًا قبليًا أو غير قبلي؟',
    nationality: `وش الجنسيات اللي ${man ? 'تقبلها' : 'تقبلينها'}؟`,
    maritalStatus: `وش الحالات الاجتماعية اللي ${man ? 'تقبلها' : 'تقبلينها'}؟`,
    children: `هل ${accept} ${man ? 'شريكة عندها' : 'شريكًا عنده'} أبناء؟`,
    smoking: `هل ${accept} ${man ? 'شريكة تدخّن' : 'شريكًا يدخّن'}؟`,
  } satisfies Record<Criterion, string>)[key];
}
/** Notes address women in the feminine. */
const womanNote = (text: string) => text.replace(/اختر(?=\s|،|$)/g, 'اختاري').replace(/حدّد(?=\s)/g, 'حدّدي');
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
export function criterionIssue(key: Criterion, value: PartnerCriteria, basics: MarriageBasics | undefined, required: boolean, gender?: string, sensitive = false): string | null {
  const rule = value[key];
  if (!rule && required && requiredCriteriaFor(gender, sensitive).includes(key)) return `حدّد تفضيلك في «${criterionLabels[key]}».`;
  if (rule && !validPartnerCriteria({[key]: rule}, basics)) return key === 'sharedLanguage' && !basics?.spokenLanguages?.length
    ? 'أضف لغة تتحدثها في «تفاصيلك» أو اختر «لا يهمني» للغة المشتركة.'
    : `أكمل اختيارك في «${criterionLabels[key]}» أو اختر «لا يهمني».`;
  return null;
}

type Props = {
  value?: PartnerCriteria; basics?: MarriageBasics; onBasics?: (patch: Partial<MarriageBasics>) => void; gender?: string; sensitiveAllowed: boolean; required: boolean; reviewing: boolean;
  confirmedKeys: string[]; feedback?: { criterion?: Criterion; text: string } | null;
  onChange: (value: PartnerCriteria) => void;
  onProgress?: (index: number, total: number, ready: boolean) => void;
  /** The first answer on a criterion's screen, with the time the screen had been showing. */
  onAnswered?: (ms: number) => void;
  /** An optional last screen (what the member is comfortable with in a partner's character). */
  extra?: { title: string; note?: string; node: ReactNode };
};

/** Partner criteria, one criterion per screen, pushing like the rest of registration. */
export const CriteriaSteps = forwardRef<SignupSlidesHandle, Props>(function CriteriaSteps(
  { value = {}, basics, onBasics, gender, sensitiveAllowed, required, reviewing, confirmedKeys, feedback, onChange, onProgress, onAnswered, extra }, ref) {
  // The shared-language rule follows the member's own language answer when they gave it, so it is not asked twice.
  const applicable = order.filter(key => !(key === 'sharedLanguage' && basics?.languageOpenness) && (sensitiveAllowed || !sensitiveCriteria.includes(key)) && (gender === 'man' || !dressCriteria.includes(key)));
  // Only unresolved criteria come back on the forward path, as on the criteria page.
  const [remaining] = useState(() => {
    const saved = new Set([...Object.keys(value).filter(key => validPartnerCriteria({[key]: value[key as Criterion]}, basics)), ...confirmedKeys]);
    return !required || reviewing ? applicable : applicable.filter(key => !saved.has(key) || !validPartnerCriteria({[key]: value[key]}, basics));
  });
  const [showAll, setShowAll] = useState(false);
  const keys = showAll ? applicable : remaining;
  // Every criterion sits on one screen; anything not chosen yet shows «لا يهمني», so the member only
  // touches the few that matter to them. The defaults are saved when they continue.
  const defaults: PartnerCriteria = required && !reviewing ? Object.fromEntries(applicable.filter(key => !value[key]).map(key => [key, { mode: 'any' }])) : {};
  const shown: PartnerCriteria = { ...defaults, ...value };
  // With nothing left to answer, one short screen confirms and offers a review.
  // With three or more hard requirements, one short round asks which could become a preference.
  // No pool figures are shown: the screen only says that every hard requirement narrows suggestions.
  const hardKeys = applicable.filter(key => value[key]?.mode === 'require');
  const [relaxed, setRelaxed] = useState<Criterion | 'none' | null>(null);
  const [tradeoffShown, setTradeoffShown] = useState(false);
  const tradeoff = required && !reviewing && (tradeoffShown || hardKeys.length >= 3);
  const steps: ('all' | 'extra' | 'done' | 'tradeoff')[] = ['all', ...(tradeoff ? ['tradeoff' as const] : []), ...(extra ? ['extra' as const] : [])];
  const [index, setIndex] = useState(0);
  const [issue, setIssue] = useState<{ criterion: Criterion; text: string } | null>(null);
  const step = steps[Math.min(index, steps.length - 1)];
  useEffect(() => { if (step === 'tradeoff') setTradeoffShown(true); }, [step]);
  const tradeoffKeys = relaxed && relaxed !== 'none' && !hardKeys.includes(relaxed) ? [...hardKeys, relaxed] : hardKeys;
  const tradeoffOrder = applicable.filter(key => tradeoffKeys.includes(key));
  function chooseTradeoff(key: Criterion | 'none') {
    haptic('selection');
    // Choosing another one restores the previous choice as a hard requirement.
    let next = { ...value };
    if (relaxed && relaxed !== 'none' && next[relaxed]) next = { ...next, [relaxed]: { ...next[relaxed], mode: 'require' } };
    if (key !== 'none' && key !== relaxed && next[key]) next = { ...next, [key]: { ...next[key], mode: 'prefer' } };
    setRelaxed(key === relaxed ? null : key);
    onChange(next);
  }
  const container = useRef<HTMLElement>(null), heading = useRef<HTMLHeadingElement>(null), previous = useRef(index);
  const shownAt = useRef<number | null>(performance.now());
  useEffect(() => { shownAt.current = performance.now(); }, [index, showAll]);
  const answered = (next: PartnerCriteria) => {
    if (shownAt.current !== null) { onAnswered?.(performance.now() - shownAt.current); shownAt.current = null; }
    onChange(next);
  };

  function push(dir: 'next' | 'back', change: () => void) {
    const apply = () => { setIssue(null); change(); };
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
    if (applicable.includes(criterion) && index !== 0) setIndex(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feedback]);

  const shownFeedback = issue ?? (step === 'all' && feedback?.criterion ? feedback : null);
  useLayoutEffect(() => {
    if (previous.current !== index) {
      previous.current = index;
      const scroller = container.current?.closest<HTMLElement>('[data-nf-intake-scroll]');
      if (scroller) scroller.scrollTo({top: 0, behavior: 'instant'}); else window.scrollTo({top: 0, behavior: 'instant'});
      if (!shownFeedback) focusAfterFrame(heading.current);
    }
    if (shownFeedback) container.current?.querySelector<HTMLElement>(`[data-criterion="${shownFeedback.criterion}"]`)?.focus({preventScroll: true});
  }, [index, shownFeedback]);

  const reportProgress = useRef(onProgress);
  reportProgress.current = onProgress;
  const firstIssue = step === 'all' ? applicable.map(key => ({ criterion: key, text: criterionIssue(key, shown, basics, required, gender, sensitiveAllowed) })).find(item => item.text) : undefined;
  const currentIssue = firstIssue?.text ?? null;
  useLayoutEffect(() => { reportProgress.current?.(index, steps.length, !currentIssue); }, [index, steps.length, currentIssue]);

  useImperativeHandle(ref, () => ({
    advance() {
      if (firstIssue?.text) { haptic('warning'); setIssue({ criterion: firstIssue.criterion, text: firstIssue.text }); return true; }
      if (step === 'all' && Object.keys(defaults).length) onChange(shown);
      if (index >= steps.length - 1) return false;
      move(index + 1); return true;
    },
    back() { if (index === 0) return false; move(index - 1); return true; },
  }));


  const she = gender === 'woman';
  const title = step === 'extra' ? extra!.title : step === 'done' ? 'معاييرك محفوظة' : step === 'tradeoff' ? (she ? 'لو لازم تخلّين واحد منها مرن، أي واحد؟' : 'لو لازم تخلّي واحد منها مرن، أي واحد؟') : (she ? 'وش يهمّك في شريكك؟' : 'وش يهمّك في شريكتك؟');
  const note = step === 'extra' ? extra!.note : step === 'tradeoff' ? (she ? 'كل شرط أساسي يضيّق ترشيحاتك. اللي تخلّينه مرن يبقى مفضّلًا عندك، وما ينحذف.' : 'كل شرط أساسي يضيّق ترشيحاتك. اللي تخلّيه مرن يبقى مفضّلًا عندك، وما ينحذف.') : step === 'done' ? (gender === 'woman' ? 'تقدرين تكمّلين، أو تراجعين معاييرك وتعدّلينها.' : 'تقدر تكمّل، أو تراجع معاييرك وتعدّلها.') : (she ? 'كل شيء يبدأ على «لا يهمني». غيّري اللي يهمّك فقط.' : 'كل شيء يبدأ على «لا يهمني». غيّر اللي يهمّك فقط.');
  return <section ref={container} className="wd-signup-slides wd-criteria-steps" aria-label="معايير الشريك" data-chapter="criteria" data-question={step}>
    <div className="wd-slide-content">
      <div className="wd-slide-heading">
        {index === 0 && step !== 'done' ? <ChapterArt name="priorities" fallback={<LogoHero size="small"/>}/> : <LogoHero size="small"/>}
        <h1 ref={heading} tabIndex={-1}>{title}</h1>
        {note && <p className="wd-slide-kicker">{note}</p>}
      </div>
      <div className="wd-slide-body">
        {step === 'tradeoff' && <div className="nf-marriage-fields" data-slideshow><fieldset className="nf-detail-choices wd-criteria-tradeoff"><legend className="wd-visually-hidden">اختر شرطًا واحدًا يصير تفضيلًا</legend><div role="group">
          {tradeoffOrder.map(key => <button type="button" key={key} aria-pressed={relaxed === key} onClick={() => chooseTradeoff(key)}>{criterionLabels[key]}{relaxed === key && <small> · صار تفضيلًا</small>}</button>)}
          <button type="button" aria-pressed={relaxed === 'none'} onClick={() => chooseTradeoff('none')}>كلها أساسية عندي</button>
        </div></fieldset></div>}
        {step === 'extra' ? extra!.node : step === 'all' && <PartnerCriteriaFields all skip={order.filter(key => !applicable.includes(key))} reviewing={reviewing} feedback={shownFeedback}
          confirmedKeys={confirmedKeys} required={required} value={step === 'all' ? shown : value} sensitiveAllowed={sensitiveAllowed} gender={gender} basics={basics} onBasics={onBasics} onChange={answered}/>}
        {index === 0 && <details className="nf-intake-draft-help wd-criteria-privacy"><summary><LockKeyhole size={14} aria-hidden="true"/><span>تفضيلاتك خاصة بك</span><ChevronLeft size={14} aria-hidden="true"/></summary>
          <p>ترشيحاتك تراعي شروطك الأساسية دائمًا. إذا قلّت عن ثلاثة، قد يظهر «ترشيح قريب» يختلف في تفضيل واحد. ويمكنك تصفّح بقية الملفات واختيار الطلبات التي تناسبك.</p>
        </details>}
        {false && required && !reviewing && remaining.length < applicable.length && (step === 'done' || index === 0) &&
          <button type="button" className="f-link" aria-expanded={showAll} onClick={() => push('next', () => { setShowAll(!showAll); setIndex(0); })}>
            {showAll ? 'عرض المتبقي فقط' : 'مراجعة المعايير المحفوظة'}</button>}
      </div>
    </div>
  </section>;
});
