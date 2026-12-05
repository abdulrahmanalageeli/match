import { sharedDecisionLabel, sharedDecisionPrompt } from '../compatibility/sharedDecisions';
import { offeredOptions } from '../compatibility/practical-catalog';
import { assessmentProgress } from './openingResults';
import { openingHighlights } from './openingEvidence';
import { statementContext } from './statementContext';
import { OpeningWords } from './OpeningWords';
import { resolvePartnerDefaults } from './partnerDefaults';
import { portraitLines } from './personalPortrait';
import { lunaLine, traitDomainOf, traitMirrors, type LunaLine } from './lunaVoice';
import { LunaReveal, PortraitCard, PortraitClosing, portraitOf, portraitPhrase } from './PortraitCard';
import { assessmentReviewPairs } from './assessmentReview';
import { AssessmentReview, useAssessmentReviews } from './AssessmentReviewPanel';
import { AnswerScale } from './AnswerScale';
import { nextQuestion, questionResumeKey, readQuestion, rememberQuestion } from './questionJourney';
import { Sheet } from '../community/Sheet';
import { feedback } from '../feedback/haptics';
import memberAr from '../member-copy.ts';
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { launchEvent } from '../launchEvents';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Check, ChevronDown, LockKeyhole, Pencil } from '../BrandIcons';
import legacyTraits from '../compatibility/personality-catalog-v1.json';
import { parentingApplicable } from '../compatibility/parenting.mjs';
import type { PartnerCriteria } from '../compatibility/marriage';
import { dimensionsForVersion, hasPartnerQuestion } from '../compatibility/model';
import { personalityQuestionsFor } from '../compatibility/personality';
import { optionLabel, questionPrompt } from '../compatibility/question-voice.mjs';
import { MotionPressButton } from '../motion/Reanimated';
import type { InterviewSelection } from './model';
import type { InterviewChoiceHelp, InterviewProposal, InterviewStatement } from './types';
import './hybrid-assessment.css';
import './personal-portrait.css';

type Choices = Record<string, string[]>;
export const sessionSteps = ['قصتك', 'اختياراتك', 'المراجعة'] as const;
const assessmentTopics = ['أساسيات الزواج', 'الحياة اليومية والعائلة', 'القيم وأسلوب الحياة', 'الحوار عند الاختلاف'];

export function LunaSessionSteps({ current }: { current: typeof sessionSteps[number] | 'complete' }) {
  const active = current === 'complete' ? sessionSteps.length : sessionSteps.indexOf(current);
  return <ol className="wi-luna-steps" aria-label="مراحل جلسة التوافق">
    {sessionSteps.map((step, index) => <li key={step} aria-current={step === current ? 'step' : undefined} data-done={index < active || undefined}>
      <span className="wi-step-dot" aria-hidden="true">{index < active && <Check size={10}/>}</span>{step}
    </li>)}
  </ol>;
}
type Gender = 'woman' | 'man';
type Field = {
  id: string;
  label: string;
  prompt: string;
  options: { code: string; label: string }[];
};
type Visit = { fieldId?: string; editing?: boolean };

type Card = {
  selfOnly: boolean;
  self: Field;
  partner: Field;
  personality: Field[];
};

const themes = [
  { dimensions: ['children_plan', 'marriage_timeline', 'residence_plan', 'housing_arrangement'] },
  { dimensions: ['wife_work', 'financial_provision', 'money_management', 'domestic_labor', 'family_authority', 'parenting_approach'] },
  { dimensions: ['faith_routine', 'social_boundaries', 'social_rhythm', 'closeness_pace'] },
  { dimensions: ['conflict_response', 'repair_after_conflict'] },
];

const personalityByDimension: Record<string, string[]> = {
  domestic_labor: ['prepare_early', 'follow_through', 'unfinished_tasks'],
  social_rhythm: ['group_energy', 'quiet_settings'],
  social_boundaries: ['start_conversation'],
  closeness_pace: ['prefer_familiar', 'try_new_ideas', 'explore_views'],
  conflict_response: ['calm_before_acting', 'harsh_words', 'perspective_taking'],
  repair_after_conflict: ['make_amends', 'lasting_tension', 'stress_recovery'],
};

const historicalThemes = [
  { dimensions: ['children_plan', 'marriage_timeline', 'residence_plan', 'housing_arrangement'] },
  { dimensions: ['wife_work', 'financial_provision', 'domestic_labor', 'family_authority', 'parenting_approach'] },
  { dimensions: ['faith_routine', 'mixed_gatherings', 'public_event_attendance', 'social_rhythm', 'closeness_pace'] },
  { dimensions: ['match_disagreement_style', 'repair_after_conflict'] },
];

const historicalTraitsByDimension: Record<string, string[]> = {
  domestic_labor: ['planning'],
  social_rhythm: ['social_energy', 'quiet_comfort', 'novelty'],
  mixed_gatherings: ['initiative'],
  closeness_pace: ['openness', 'depth', 'closeness', 'reassurance'],
  match_disagreement_style: ['conflict_pace', 'directness'],
  repair_after_conflict: ['support'],
};

const helpScenarios: Record<string, string> = {
  'preference:shared_budget:self': 'لو زادت مصاريف البيت هذا الشهر، كيف تحبّ أن ترتّبا الميزانية؟',
  'preference:family_boundaries:self': 'لو اقترح أحد الأهل تغيير قرار يخصّ بيتكما، كيف تحبّ أن تتعاملا معه؟',
  'preference:repair_after_conflict:self': 'بعد اختلاف بسيط بينكما، ما الذي يساعدك على العودة إلى الحديث؟',
};
const number = new Intl.NumberFormat('ar-SA');

type CatalogVersions = { practical?: string; personality?: string };

function makeThemeCards(gender?: Gender, historical = false, manualCatalog?: CatalogVersions) {
  const practicalVersion = manualCatalog?.practical ?? (historical ? 'marriage-v3' : 'marriage-v4');
  const traitVersion = manualCatalog?.personality ?? (historical ? 'personality-v1' : 'personality-v2');
  const topics = dimensionsForVersion(practicalVersion);
  const questions = personalityQuestionsFor(traitVersion);
  const layout = traitVersion === 'personality-v1' ? historicalTraitsByDimension : personalityByDimension;
  // Older manuals keep their own catalog order. Every personality item stays reachable
  // when the two catalog versions attach a trait to different practical questions.
  const ordered = practicalVersion === 'marriage-v4' ? themes : practicalVersion === 'marriage-v3' ? historicalThemes
    : [{dimensions: topics.map(topic => topic.id)}];
  const assigned = new Set(topics.flatMap(topic => layout[topic.id] ?? []));
  const remaining = questions.filter(question => !assigned.has(question.id)).map(question => question.id);
  const lastId = ordered.at(-1)?.dimensions.at(-1);
  return ordered.map(theme => ({
    cards: theme.dimensions.map((id): Card => {
      const dimension = topics.find(item => item.id === id)!;
      return {
        selfOnly: !hasPartnerQuestion(id, practicalVersion),
        self: {
          id: `preference:${id}:self`,
          label: dimension.title,
          prompt: questionPrompt(id, 'self', gender, dimension.selfPrompt),
          options: dimension.options.map(option => ({ code: option.code, label: optionLabel(id, 'self', option.code, gender, option.self) })),
        },
        partner: {
          id: `preference:${id}:partner`,
          label: dimension.title,
          prompt: questionPrompt(id, 'partner', gender, dimension.partnerPrompt),
          options: dimension.options.map(option => ({ code: option.code, label: optionLabel(id, 'partner', option.code, gender, option.partner) })),
        },
        personality: [...(layout[id] ?? []), ...(id === lastId ? remaining : [])].map(questionId => {
          const question = questions.find(item => item.id === questionId)!;
          return {
            id: `personality:${questionId}:self`,
            label: question.title,
            prompt: question.prompt,
            options: question.options.map(option => ({ code: option.code, label: option.label })),
          };
        }),
      };
    }),
  }));
}

function selected(field: Field, choices: Choices) {
  const values = choices[field.id];
  return values?.length === 1 ? field.options.find(option => option.code === values[0]) : undefined;
}

function perspective(field: Field) {
  if (field.id.endsWith(':partner')) return 'ما أتمناه من شريكي';
  return field.id.startsWith('personality:') ? 'عن شخصيتي' : 'عنّي';
}

function AnswerList({ fields, groups, lead, tail, choices, preview, inferred, sourceOf, onChoose, onDetails, disabled = false }: {
  fields: readonly Field[];
  /** The answers by phase of the questionnaire; without it, one list. */
  groups?: readonly { title: string; fields: readonly Field[] }[];
  /** Shown first inside the list (what Luna heard for the profile) and last (the private notes). */
  lead?: ReactNode;
  tail?: ReactNode;
  choices: Choices;
  preview?: string;
  inferred: ReadonlySet<string>;
  sourceOf?: (field: Field) => string | undefined;
  onChoose?: (id: string, code: string) => void;
  onDetails?: () => void;
  disabled?: boolean;
}) {
  return <>
    <details className="wi-all-answers">
      <summary>
        <span><strong><LockKeyhole size={15} aria-hidden="true"/>{groups ? 'كل إجاباتك' : `إجاباتي (${number.format(fields.length)})`}</strong>
          {groups ? <small>{number.format(fields.length)} إجابة · اضغط أي إجابة لتعديلها</small> : preview && <small>{preview}</small>}</span><ChevronDown size={16} aria-hidden="true"/>
      </summary>
      {lead}
      {(groups ?? [{ title: '', fields }]).filter(group => group.fields.length).map(group => <div key={group.title || 'all'} className="wi-summary-fields" role={group.title ? 'group' : undefined} aria-label={group.title || undefined}>
        {group.title && <h3 className="wi-summary-phase">{group.title}</h3>}
        {group.fields.map(field => {
          const answer = selected(field, choices);
          const side = perspective(field);
          const source = [inferred.has(field.id) && 'اقتراح من إجابتك', sourceOf?.(field)].filter(Boolean).join(' · ');
          // A statement is shown in full: a topic title alone can invert a reverse-worded one («إكمال المهام» for «أحيانًا أبدأ… وما أكملها»).
          const content = <><span><small>{field.id.startsWith('personality:') ? field.prompt : field.label}</small>
            <span className="wi-summary-perspective" data-side={field.id.endsWith(':partner') ? 'partner' : 'self'}>{side}</span>
            {source && <small className="wi-summary-source">{source}</small>}
            <strong>{answer?.label ?? 'اختر إجابتك'}</strong>
            {field.id === 'preference:marriage_timeline:self' && answer?.code === 'D' && <small>يمكنك ترك الموعد مفتوحًا إلى أن تتضح خطتك.</small>}
          </span>{onChoose && <Pencil size={15} aria-hidden="true"/>}</>;
          if (onChoose && field.id.startsWith('personality:')) return <details key={field.id} className="wi-personality-review">
            <summary className="wi-summary-answer" data-field-id={field.id}>{content}</summary>
            <AnswerScale label={field.prompt} options={field.options} value={answer?.code} disabled={disabled}
              onChange={code => onChoose(field.id, code)}/>
          </details>;
          return onChoose ? <label key={field.id} className="wi-summary-answer" data-field-id={field.id}>
            {content}
            <select aria-label={`${field.label}، ${side}`} value={answer?.code ?? ''} disabled={disabled} onChange={event => onChoose(field.id, event.target.value)}>
              {!answer && <option value="" disabled>اختر إجابتك</option>}
              {field.options.map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
            </select>
          </label> : <div key={field.id} className="wi-summary-answer" data-field-id={field.id}>{content}</div>;
        })}
      </div>)}
      {tail}
    </details>
    {onDetails && <button type="button" className="wi-link wi-review-details" onClick={onDetails}>تفاصيل المراجعة</button>}
  </>;
}

export function ConfirmedAnswers({ confirmed, gender, inferredPartnerIds, onEdit, onDetails }: {
  confirmed: readonly InterviewSelection[]; gender?: Gender; inferredPartnerIds?: readonly string[];
  onEdit?: (id: string, code: string) => void;
  onDetails?: () => void;
}) {
  const historical = confirmed.some(item=>legacyTraits.some(trait=>item.id==='personality:'+trait.id+':self'));
  const choices = Object.fromEntries(confirmed.map(item => [item.id, item.values]));
  const fields = makeThemeCards(gender,historical).flatMap(group => group.cards.flatMap(assessmentFields)).filter(field => selected(field,choices));
  const inferred = new Set(inferredPartnerIds);
  const omitFromHighlights = inferredPartnerIds ? inferred : new Set(fields.filter(field => field.id.endsWith(':partner')).map(field => field.id));
  // The partner wish comes from a topic the first two lines don't cover, so the three lines never
  // restate one subject (and never set «لا أرغب في الإنجاب» beside «ترغب في الإنجاب»).
  const shownTopics = ['children_plan', 'conflict_response', 'match_disagreement_style'];
  const highlights = portraitLines([
    fields.filter(field => field.id === 'preference:children_plan:self'),
    fields.filter(field => ['preference:conflict_response:self', 'preference:match_disagreement_style:self'].includes(field.id)),
    fields.filter(field => field.id.endsWith(':partner') && !shownTopics.some(topic => field.id === `preference:${topic}:partner`)),
  ], choices, omitFromHighlights);
  return <section className="wi-confirmed-answers" aria-label="إجاباتي المحفوظة">
    {highlights.length > 0 && <dl className="wi-receipt-highlights">
      {highlights.map(({field, phrase}) => <div key={field.id}>
        <dt>{field.id.endsWith(':partner') ? `تفضيلك في الشريك · ${field.label}` : field.label}</dt><dd>{phrase}</dd>
      </div>)}
    </dl>}
    <AnswerList fields={fields} choices={choices}
      inferred={inferred} onChoose={onEdit} onDetails={onDetails}/>
  </section>;
}

function assessmentFields(card: Card) {
  return card.selfOnly ? [card.self, ...card.personality] : [card.self, card.partner, ...card.personality];
}

const practicalTopics = [
  { id: 'housing', title: 'السكن بعد الزواج', dimensions: ['residence_plan', 'housing_arrangement'] },
  { id: 'household-finances', title: 'المصاريف والميزانية', dimensions: ['financial_provision', 'money_management'] },
];
const traitTopics: Record<string, string> = {
  domestic_labor: 'التنظيم والالتزام',
  social_rhythm: 'التجمعات والهدوء',
  closeness_pace: 'التجربة وتقبّل الاختلاف',
  conflict_response: 'تعاملك وقت الاختلاف',
  repair_after_conflict: 'العودة للحديث بعد الاختلاف',
};

function compositionFor(field: Field, card: Card, cards: readonly Card[]) {
  const dimension = card.self.id.split(':')[1];
  if (field.id.startsWith('personality:')) {
    if (card.personality.length < 2) return;
    return { id: `personality:${dimension}`, title: traitTopics[dimension] ?? field.label, fields: card.personality };
  }
  const group = practicalTopics.find(item => item.dimensions.includes(dimension));
  const members = group ? cards.filter(item => group.dimensions.includes(item.self.id.split(':')[1])) : [card];
  const fields = members.flatMap(item => item.selfOnly ? [item.self] : [item.self, item.partner]);
  if (fields.length > 1) return { id: group?.id ?? dimension, title: group?.title ?? card.self.label, fields };
}

/** Sensitive questions say with the question itself that the answer stays off the profile; the label line has room, the card does not. */
function fieldPrivacy(id: string) {
  return id.startsWith('preference:wife_work:') ? 'ما تظهر في ملفك' : null;
}

function ChoiceCard({ field, value, onChoose, disabled, compact = false, shared = false, help, evidence, composed = false, allOptions = false }: {
  /** Archived assessments show every option of their own catalog. */
  allOptions?: boolean;
  field: Field;
  value?: string;
  onChoose: (value: string) => void;
  disabled: boolean;
  compact?: boolean;
  shared?: boolean;
  help?: ReactNode;
  evidence?: ReactNode;
  composed?: boolean;
}) {
  const partner = field.id.endsWith(':partner');
  return <fieldset className="wi-hybrid-field" data-field-id={field.id} data-compact={compact || undefined} data-side={partner ? 'partner' : 'self'}>
    <legend tabIndex={-1}>
      {!(compact && composed) && <span className="wi-field-side">{shared ? 'ترتيب أفضّله لنا' : compact ? 'عن شخصيتي' : partner ? 'في شريك حياتي' : 'في حياتي'}{fieldPrivacy(field.id) && ` · ${fieldPrivacy(field.id)}`}</span>}
      {field.prompt}
    </legend>
    {evidence}
    {compact ? <AnswerScale label={field.prompt} value={value} options={field.options} disabled={disabled} onChange={onChoose}/> :
    <div className="wi-hybrid-options">
      {(allOptions || !field.id.startsWith('preference:') ? field.options : offeredOptions(field.id.split(':')[1], field.options, value)).map(option => <Fragment key={option.code}>
        <MotionPressButton
          className="wi-hybrid-option"
          aria-pressed={value === option.code}
          onClick={() => onChoose(option.code)}
          disabled={disabled}
        >
          <span className="wi-hybrid-option-mark" aria-hidden="true">{value === option.code && <Check size={13}/>}</span>{option.label}
        </MotionPressButton>
      </Fragment>)}
    </div>}
    {help}
  </fieldset>;
}

function ChoiceHelp({ field, request, onChoose, disabled, shared = false, secondary }: {
  shared?: boolean;
  secondary?: ReactNode;
  field: Field;
  request: (fieldId: string, description?: string, priorAnswer?: string) => Promise<InterviewChoiceHelp>;
  onChoose: (value: string) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [clarification, setClarification] = useState('');
  const [explanation, setExplanation] = useState<Extract<InterviewChoiceHelp, { explanations: unknown }>>();
  const [proposal, setProposal] = useState<Extract<InterviewChoiceHelp, { code: unknown }>>();
  const [busy, setBusy] = useState<'explain' | 'map'>();
  const [error, setError] = useState('');
  const input = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const option = field.options.find(item => item.code === proposal?.code);
  // Luna always answers a description with something to tap: one proposal, or the two nearest options.
  const nearest = (proposal?.nearest ?? []).map(code => field.options.find(item => item.code === code)).filter((item): item is Field['options'][number] => Boolean(item));
  const pair = proposal?.code === null ? nearest : [];
  const alternate = option ? nearest.find(item => item.code !== option.code) : undefined;
  const needsClarification = proposal?.code === null;
  const choose = (code: string) => { onChoose(code); setDescription(''); setClarification(''); setProposal(undefined); setOpen(false); };
  const answerText = needsClarification ? clarification : description;

  async function ask(mode: 'explain' | 'map') {
    if (busy || disabled) return;
    setError('');
    setBusy(mode);
    try {
      const answer = mode === 'explain' ? await request(field.id)
        : await request(field.id, answerText.trim(), needsClarification ? description.trim() : undefined);
      if ('explanations' in answer) setExplanation(answer);
      else {
        if (needsClarification) setDescription(previous => [previous, clarification].join(' ').slice(-450));
        setClarification('');
        setProposal(answer);
      }
    } catch {
      setError('تعذّرت مساعدة لونا الآن. تقدر تحاول مرة ثانية أو تختار إجابتك مباشرة.');
    } finally {
      setBusy(undefined);
    }
  }

  return <div className="wi-card-help">
    <div className="wi-question-tools">
      <button type="button" className="wi-link" aria-haspopup="dialog" aria-expanded={open} onClick={event => {
        event.currentTarget.focus({preventScroll: true});
        setOpen(true);
      }}>
        مساعدة لونا <ChevronDown size={14} aria-hidden="true"/>
      </button>
      {secondary}
    </div>
    {open && <Sheet title="مساعدة لونا" className="wi-context-sheet" localBack swipeToDismiss onClose={() => setOpen(false)}>
      <div className="wi-context-sheet-body wi-choice-help" data-clarifying={needsClarification || undefined}>
        <div className="wi-choice-help-heading">
          <img src="/brand/wudayn-emblem-v2.png" width={20} height={22} alt=""/>
          <strong>{needsClarification && !pair.length ? 'لونا تستوضح' : 'لونا'}</strong>
          {!explanation && <button type="button" className="wi-link" onClick={() => void ask('explain')} disabled={disabled || Boolean(busy)}>اشرحي الخيارات</button>}
        </div>
        {!explanation && !proposal && helpScenarios[field.id] && <p>{helpScenarios[field.id]}</p>}
        {explanation && <div className="wi-choice-explanations">
          <dl>{field.options.map(item => <div key={item.code}><dt>{item.label}</dt><dd>{explanation.explanations[item.code]}</dd></div>)}</dl>
        </div>}
        {needsClarification && !pair.length && <p className="wi-choice-proposal" role="status">{proposal.message}</p>}
        {pair.length > 0 && <div className="wi-choice-proposal wi-choice-pair" role="group" aria-label="أقرب خيارين لوصفك">
          <small>أقرب خيارين لوصفك</small>
          <p role="status">{proposal?.message}</p>
          {pair.map(item => <MotionPressButton key={item.code} className="wi-button wi-choice-near" disabled={disabled || Boolean(busy)} onClick={() => choose(item.code)}>
            <span>{item.label}</span><Check size={15} aria-hidden="true"/></MotionPressButton>)}
        </div>}
        <label htmlFor={`${id}-answer`}>{pair.length ? 'أو وضّح أكثر' : needsClarification ? 'ردّ على لونا' : 'أو قلها بطريقتك'}</label>
        <textarea ref={input} id={`${id}-answer`} rows={2} maxLength={450} value={answerText} disabled={Boolean(busy) || disabled}
          placeholder={needsClarification ? 'اكتب توضيحك هنا…' : 'اكتب اللي يناسبك…'}
          onChange={event => {
            if (needsClarification) setClarification(event.target.value);
            else { setDescription(event.target.value); setProposal(undefined); }
            setError('');
          }}/>
        {!option && <button type="button" className="wi-link wi-choice-map" disabled={disabled || Boolean(busy) || !answerText.trim()} onClick={() => void ask('map')}>{needsClarification ? 'إرسال التوضيح' : 'اقترحي أقرب خيار'}<ArrowLeft size={14} aria-hidden="true"/></button>}
        {busy && <p role="status">{busy === 'map' ? 'لونا تقرأ وصفك…' : 'لونا توضّح الفرق…'}</p>}
        {error && <p role="status">{error}</p>}
        {proposal && option && <div className="wi-choice-proposal">
          <small>اقتراح لونا</small><strong>{option.label}</strong>
          <p role="status">{proposal.message}</p>
          <div className="wi-choice-proposal-actions">
            <MotionPressButton className="wi-button wi-button-primary" disabled={disabled || Boolean(busy)} onClick={() => choose(option.code)}>{shared ? 'اعتمد هذا الخيار لنا' : 'استخدم هذا الخيار'}<Check size={15} aria-hidden="true"/></MotionPressButton>
            <button type="button" className="wi-link" onClick={() => { setProposal(undefined); input.current?.focus(); }}>تعديل الوصف</button>
          </div>
          {alternate && <button type="button" className="wi-link wi-choice-alternate" disabled={disabled || Boolean(busy)} onClick={() => choose(alternate.code)}>أو الأقرب الثاني: {alternate.label}</button>}
        </div>}
      </div>
    </Sheet>}
  </div>;
}

function ReviewChoice({ field, value, suggested, source, side, disabled, onChoose, allOptions = false }: {
  allOptions?: boolean;
  field: Field;
  value?: string;
  suggested?: string;
  source?: string;
  side: string;
  disabled: boolean;
  onChoose: (value: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  if (!value && suggested && !editing) return <div className="wi-hybrid-review-row wi-hybrid-proposed-row">
    <span>{field.label}<small>{side} · مقترح</small><strong className="wi-hybrid-proposed-value">{suggested}</strong></span>
    <button type="button" className="wi-link" disabled={disabled} onClick={() => setEditing(true)}><Pencil size={14} aria-hidden="true"/> تعديل</button>
  </div>;
  if (field.id.startsWith('personality:')) return <div className="wi-hybrid-review-row wi-personality-review">
    <span>{field.prompt}<small>{side}{source && ` · ${source}`}</small></span>
    <AnswerScale label={field.prompt} options={field.options} value={value} disabled={disabled} onChange={onChoose}/>
  </div>;
  return <label className="wi-hybrid-review-row">
    <span>{field.label}<small>{side}{source && ` · ${source}`}</small>
    </span>
    <select aria-label={`${field.label}، ${side}`} value={value ?? ''} disabled={disabled} onChange={event => onChoose(event.target.value)}>
      <option value="" disabled>{suggested ? 'اختيار إجابة' : 'اختر إجابتك'}</option>
      {(!allOptions && field.id.startsWith('preference:') ? offeredOptions(field.id.split(':')[1], field.options, value) : field.options).map(option => <option key={option.code} value={option.code}>{option.label}</option>)}
    </select>
  </label>;
}

function PartnerRow({item, choices, inferred, disabled, onChoose, allOptions = false}: {
  item: Card; choices: Choices; inferred: boolean; disabled: boolean; onChoose: (code: string) => void; allOptions?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return <details className="wi-partner-default" data-suggested={inferred || undefined} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary><span>{item.self.label} · عنّي: {selected(item.self, choices)?.label}</span>
      <strong>{inferred ? 'اقتراح للشريك' : 'اختيارك للشريك'}: {selected(item.partner, choices)?.label}</strong><small>تعديل</small></summary>
    {open && <ChoiceCard allOptions={allOptions} field={item.partner} value={selected(item.partner, choices)?.code} disabled={disabled} onChoose={onChoose}/>}
  </details>;
}

type LayoutContext = {
  gender?: Gender; historical?: boolean; manualCatalog?: CatalogVersions; direct?: boolean; childrenCount?: number;
  partnerChildren?: PartnerCriteria['children']; unresolvedPartnerIds?: readonly string[];
};

function assessmentLayout(explicit: Choices, savedChoices: Choices, {gender, historical=false, manualCatalog, direct=false, childrenCount, partnerChildren, unresolvedPartnerIds=[]}: LayoutContext) {
  const blocked = new Set(unresolvedPartnerIds);
  const practicalVersion = manualCatalog?.practical ?? (historical ? 'marriage-v3' : 'marriage-v4');
  const currentPractical = practicalVersion === 'marriage-v4';
  if (currentPractical) blocked.add('preference:residence_plan:partner');
  if (direct && !currentPractical) for (const dimension of dimensionsForVersion(practicalVersion)) blocked.add(`preference:${dimension.id}:partner`);
  const {choices, inferred} = resolvePartnerDefaults(explicit, savedChoices, blocked);
  const allThemes = makeThemeCards(gender,historical,manualCatalog);
  const relevant = (item: Card, values: Choices) => !currentPractical || item.self.id !== 'preference:parenting_approach:self' ||
    parentingApplicable({children_plan:values['preference:children_plan:self']?.[0]},childrenCount,partnerChildren);
  const cards = allThemes.flatMap((theme, themeIndex) => theme.cards.map(card => ({ ...card, themeIndex })));
  const fields = cards.filter(item => relevant(item, choices)).flatMap(assessmentFields);
  return { choices, inferred, cards, fields, relevant, blocked, currentPractical };
}

type Progress = ReturnType<typeof assessmentProgress>;
function OpeningCounts({progress, proposed, total}: {progress: Progress; proposed: number; total: number}) {
  const corrected = proposed - progress.openingPending - progress.openingMatched;
  return <span className="wi-opening-result" data-proposed={proposed} data-pending={progress.openingPending} data-matched={progress.openingMatched} data-remaining={progress.remaining}>
    <strong className="wi-opening-count-title">اختصرنا لك من رسالتك الأولى <span className="wi-opening-count-pair"><bdi>{number.format(proposed)}</bdi> من أصل <bdi>{number.format(total)}</bdi> إجابة</span></strong>
    <span className="wi-opening-count-states">
      {progress.openingPending > 0 && <span><bdi>{number.format(progress.openingPending)}</bdi> للمراجعة</span>}
      {progress.openingMatched > 0 && <span><bdi>{number.format(progress.openingMatched)}</bdi> محفوظة كما هي</span>}
      {corrected > 0 && <span><bdi>{number.format(corrected)}</bdi> عدّلتها</span>}
      <span aria-label={`إجابات التوافق المتبقية ${number.format(progress.remaining)}`}><bdi>{number.format(progress.remaining)}</bdi> متبقية</span>
    </span>
  </span>;
}

function openingSide(field: Field) {
  return field.id.startsWith('personality:') ? 'عن شخصيتي' : field.id.endsWith(':partner') ? 'تفضيلي في الشريك' : 'عنّي';
}

export function OpeningInsights({openingTurnId, openingText, proposals, choices, savedChoices, onChoose, disabled, ...context}: LayoutContext & {
  openingTurnId: string; openingText: string; proposals: readonly InterviewProposal[]; choices: Choices; savedChoices: Choices;
  onChoose: (id: string, code: string) => void; disabled: boolean;
}) {
  const layout = assessmentLayout(choices, savedChoices, context);
  const progress = assessmentProgress(layout.fields, layout.choices, savedChoices, proposals, openingTurnId);
  const highlights = openingHighlights(openingText, openingTurnId, proposals, progress.extracted);
  const proposed = new Set(highlights.flatMap(part => part.sources.map(source => source.id))).size;
  if (!highlights.length) return <p className="wi-opening-empty">نكمّل الإجابات بالأسئلة بعد هذا السؤال.</p>;
  return <details className="wi-opening-insights">
    <summary><OpeningCounts progress={progress} proposed={proposed} total={layout.fields.length}/><ChevronDown size={16} aria-hidden="true"/></summary>
    <OpeningWords text={openingText} fields={layout.fields} highlights={highlights} proposals={proposals} saved={savedChoices}
      onChoose={onChoose} disabled={disabled} renderChoice={id => {
        const field = layout.fields.find(item => item.id === id)!;
        return <ReviewChoice allOptions={!layout.currentPractical} field={field} value={selected(field, layout.choices)?.code} side={openingSide(field)}
          disabled={disabled} onChoose={code => onChoose(id, code)}/>;
      }}/>
  </details>;
}

/**
 * Luna speaking above a question. Her words arrive right to left, each word whole. When she says
 * something back about the member, they can agree or correct it: she proposes, they decide.
 */
function LunaSays({ line, onCorrect, disabled }: { line: LunaLine; onCorrect?: () => void; disabled?: boolean }) {
  const [agreed, setAgreed] = useState(false);
  const words = line.text.split(' ');
  return <div className="wi-luna-says" data-kind={line.kind}>
    <span className="wi-luna-avatar" aria-hidden="true"><img src="/brand/wudayn-emblem-v2.png" width="18" height="21" alt=""/></span>
    <span className="wi-luna-says-name">لونا</span>
    <p><span className="mi-sr-only">{line.text}</span>
      <span className="wi-luna-says-text" aria-hidden="true">{words.map((word, index) =>
        <span key={index} style={{ '--word': index } as CSSProperties}>{word} </span>)}</span></p>
    {onCorrect && <div className="wi-luna-says-reply" style={{ '--word': words.length } as CSSProperties}>
      {agreed ? <span role="status"><Check size={14} aria-hidden="true"/> تمام، ثبّتها.</span> : <>
        <button type="button" disabled={disabled} onClick={() => { feedback('selection'); setAgreed(true); }}>صح، هذا أنا</button>
        <button type="button" disabled={disabled} onClick={onCorrect}>مو بالضبط</button>
      </>}
    </div>}
  </div>;
}

export function HybridAssessment({
  memberId, measurementOwner, initialField, name,
  portraitPartnerSourceKnown = true, statements = [],
  choices: explicit, childrenCount, partnerChildren, direct=false, historical=false, manualCatalog, onChange, onComplete, disabled = false, completingUnavailable = false, gender, aiProposals = [], savedChoices = {}, openingTurnId, openingText = '', onClarify, onChoiceHelp, reviewOptions, reviewExtras, unresolvedPartnerIds = [], receiptInferredPartnerIds = [], actionRegion, notesRegion, headerBack = false, lunaNotes,
}: {
  memberId?: string; measurementOwner?: string; initialField?:string;
  /** Registration: the member's first name, for Luna to address them by. It never leaves the device through Luna. */
  name?: string;
  choices: Choices;
  childrenCount?: number;
  partnerChildren?: PartnerCriteria['children'];
  historical?: boolean;
  manualCatalog?: CatalogVersions;
  onChange: (choices: Choices, changedIds?: readonly string[]) => void;
  direct?: boolean;
  unresolvedPartnerIds?: readonly string[];
  onComplete: (choices: InterviewSelection[], inferredIds: string[]) => void;
  disabled?: boolean;
  completingUnavailable?: boolean;
  gender?: Gender;
  openingTurnId?: string;
  openingText?: string;
  savedChoices?: Choices;
  receiptInferredPartnerIds?: readonly string[];
  portraitPartnerSourceKnown?: boolean;
  statements?: readonly InterviewStatement[];
  aiProposals?: readonly InterviewProposal[];
  onClarify?: () => void;
  onChoiceHelp?: (fieldId: string, description?: string, priorAnswer?: string) => Promise<InterviewChoiceHelp>;
  reviewOptions?: ReactNode;
  reviewExtras?: ReactNode;
  actionRegion?: HTMLDivElement | null;
  /** Registration: secondary review lives in Luna's notes sheet; null while it is closed. */
  notesRegion?: HTMLDivElement | null;
  /** Registration: the page header's back arrow steps back through questions. */
  headerBack?: boolean;
  /** Registration: Luna's notes open from the topic line instead of a row of their own. */
  lunaNotes?: { pending: boolean; summary: string; open: () => void };
}) {
  const composed = actionRegion !== undefined;
  const { choices, inferred, cards, fields, relevant, blocked, currentPractical } = assessmentLayout(explicit, savedChoices, { gender, historical, manualCatalog, direct, childrenCount, partnerChildren, unresolvedPartnerIds });
  const applicableFields = (values: Choices) => cards.filter(item => relevant(item, values)).flatMap(assessmentFields);
  const bookmark = questionResumeKey(memberId, historical, manualCatalog);
  const sectionPrefix = initialField === 'قسم الشخصية كاملًا' ? 'personality:' : initialField === 'قسم التوافق كاملًا' ? 'preference:' : undefined;
  const sectionFields = sectionPrefix ? fields.filter(field => field.id.startsWith(sectionPrefix)) : [];
  const [visit, setVisit] = useState<Visit>(() => {
    const requested = sectionFields[0] ?? fields.find(field => initialField && [field.id, field.label, field.prompt].includes(initialField));
    if (requested) return {fieldId: requested.id, editing: true};
    const savedId = readQuestion(bookmark, group => cards.filter(item => item.themeIndex === group && relevant(item, choices))
      .flatMap(assessmentFields).find(field => !selected(field, choices))?.id);
    if (savedId?.startsWith('edit:')) return {fieldId: savedId.slice(5), editing: true};
    return {fieldId: savedId};
  });
  const [navigatorOpen, setNavigatorOpen] = useState(false);
  const answeredOrder = useRef<string[]>([]);
  const [holding, setHolding] = useState<{ id: string; code: string }>();
  const questionList = useRef<HTMLDivElement>(null);
  const [history, setHistory] = useState<Visit[]>([]);
  const [forward, setForward] = useState<Visit[]>([]);
  const [recorded, setRecorded] = useState('');
  const movingFrom = useRef(false);
  const backwards = useRef(false);
  const previousTap = useRef<{x:number; y:number; at:number} | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusQuestion = useRef(false);
  const lastTopic = useRef<string | undefined>(undefined);
  const headingId = useId();

  const requestedField = visit.editing ? fields.find(field => field.id === visit.fieldId) : undefined;
  const activeField = requestedField ?? nextQuestion(fields, visit.fieldId, field => !selected(field, choices));
  const editField = requestedField?.id;
  const card = activeField ? cards.find(item => assessmentFields(item).includes(activeField)) : undefined;
  const topic = composed && !historical && !manualCatalog && card && activeField
    ? compositionFor(activeField, card, cards) : undefined;
  const topicId = topic?.id;
  const allSelected = fields.flatMap(field => {
    const answer = selected(field, choices);
    return answer ? [{ id: field.id, values: [answer.code] }] : [];
  });
  const implicitPartner = new Set([...inferred, ...receiptInferredPartnerIds]);
  const omittedPortraitIds = portraitPartnerSourceKnown ? implicitPartner : new Set(fields.filter(field => field.id.endsWith(':partner')).map(field => field.id));
  const preview = portraitLines([fields], savedChoices, omittedPortraitIds)[0]?.preview;
  const progress = assessmentProgress(fields, choices, savedChoices, aiProposals, openingTurnId);
  const carried = progress.pending.size;
  const measured = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!measurementOwner || !openingTurnId || measured.current === measurementOwner) return;
    measured.current = measurementOwner;
    launchEvent('luna_carried', String(carried), measurementOwner);
  }, [measurementOwner, openingTurnId, carried]);
  const available = progress.remaining;
  const wasCaptured = (field: Field) => progress.retained.has(field.id);
  const extracted = fields.filter(field => progress.extracted.has(field.id));
  const capturedCount = extracted.length;
  const highlights = openingHighlights(openingText, openingTurnId, aiProposals, progress.extracted);
  const openingIds = new Set(highlights.flatMap(part => part.sources.map(source => source.id)));
  const pendingIds = progress.pending;
  const pendingSuggestions = fields.filter(field => pendingIds.has(field.id));
  const personalityTopic = activeField?.id.startsWith('personality:');
  const topicTitle = personalityTopic ? 'عن شخصيتك' : assessmentTopics[card?.themeIndex ?? 0];
  const navigationGroups = assessmentTopics.flatMap((label, themeIndex) => {
    const questions = cards.filter(item => item.themeIndex === themeIndex && relevant(item, choices)).flatMap(assessmentFields);
    return questions.length ? [{label, themeIndex, questions}] : [];
  });
  const topicFields = personalityTopic ? fields.filter(field => field.id.startsWith('personality:'))
    : cards.filter(item => item.themeIndex === card?.themeIndex && relevant(item, choices))
      .flatMap(assessmentFields).filter(field => field.id.startsWith('preference:'));
  const topicReviewed = topicFields.filter(field => selected(field, choices) && !pendingIds.has(field.id) && !implicitPartner.has(field.id)).length;
  const reviewPairs = assessmentReviewPairs(fields, choices, new Set([...pendingIds, ...implicitPartner]));
  // The review list by phase: the four practical phases, then the personality statements.
  const reviewGroups = [
    ...assessmentTopics.map((title, themeIndex) => ({ title, fields: fields.filter(field => !field.id.startsWith('personality:')
      && cards.some(item => item.themeIndex === themeIndex && (item.self === field || item.partner === field))) })),
    { title: 'عن شخصيتك', fields: fields.filter(field => field.id.startsWith('personality:')) },
  ];
  const assessmentReview = useAssessmentReviews(memberId ?? '', manualCatalog?.practical ?? (historical ? 'marriage-v3' : 'marriage-v4'), reviewPairs);
  const sourceOf = (field: Field) => pendingIds.has(field.id) ? 'مقترح من لونا' : wasCaptured(field) ? 'يطابق اقتراح لونا' : undefined;
  const [separateFor,setSeparateFor] = useState<string>();
  const selfAnswer = card && selected(card.self, choices);
  const sharedTopic = card?.self.id.split(':')[1];
  const jointPrompt = card && sharedTopic && currentPractical && !editField && separateFor !== card.self.id
    && !card.selfOnly && !choices[card.partner.id]?.length && !blocked.has(card.partner.id)
    ? sharedDecisionPrompt(sharedTopic, gender) : undefined;
  const sharedPrompt = activeField === card?.self ? jointPrompt : undefined;
  const savedArrangement = jointPrompt && activeField === card?.partner && selfAnswer ? selfAnswer : undefined;
  const capturedPartner = currentPractical && !editField && card && activeField === card.self && sharedTopic
    && sharedDecisionPrompt(sharedTopic, gender)
    && aiProposals.some(proposal => proposal.id === card.partner.id && proposal.values[0] === choices[card.partner.id]?.[0])
    ? selected(card.partner, choices) : undefined;
  const confirmOwn = capturedPartner && card && separateFor !== card.self.id
    ? card.self.options.find(option => option.code === capturedPartner.code) : undefined;
  const partnerEvidence = confirmOwn && card
    ? aiProposals.find(proposal => proposal.id === card.partner.id)?.evidence.find(item => !item.turnId.startsWith('context:'))?.quote
    : undefined;
  const contextual = activeField && !direct && currentPractical && !selected(activeField, choices)
    ? statementContext(activeField.id, statements, Boolean(sharedPrompt)) : undefined;
  const displayField = activeField && (sharedPrompt ? {
    ...activeField, prompt: contextual?.prompt ?? sharedPrompt, options: activeField.options.map(option => ({
      ...option, label: sharedDecisionLabel(sharedTopic!, option.code, option.label),
    })),
  } : contextual?.prompt ? { ...activeField, prompt: contextual.prompt } : activeField);
  const currentEvidence = activeField && progress.extracted.has(activeField.id)
    ? aiProposals.find(proposal => proposal.id === activeField.id)?.evidence.find(item => !item.turnId.startsWith('context:'))?.quote
    : undefined;
  const screen = activeField?.id ?? card?.self.id ?? 'review';
  const retainSelf = selfAnswer && activeField === card?.partner;
  useEffect(() => {
    rememberQuestion(bookmark, editField ? 'edit:' + editField : activeField?.id);
  }, [bookmark, activeField?.id, editField]);

  useEffect(() => {
    const list = questionList.current;
    const active = list?.querySelector('[aria-current="step"]');
    if (!list || !active) return;
    const bounds = list.getBoundingClientRect();
    const row = active.getBoundingClientRect();
    if (row.bottom > bounds.bottom) list.scrollTop += row.top - bounds.top - bounds.height * .35;
  }, [navigatorOpen]);

  useLayoutEffect(() => {
    movingFrom.current = false;
    const continuingTopic = Boolean(topicId && lastTopic.current === topicId);
    lastTopic.current = topicId;
    if (!focusQuestion.current) return;
    focusQuestion.current = false;
    const title = heading.current;
    if (!title) return;
    const prompt = Array.from(title.closest('.wi-hybrid')?.querySelectorAll<HTMLElement>('.wi-hybrid-field') ?? [])
      .find(field => field.dataset.fieldId === activeField?.id)?.querySelector<HTMLElement>('legend') ?? title;
    prompt.focus({preventScroll:true});
    const scroller = title.closest<HTMLElement>('.wi-content');
    if (!scroller) {
      prompt.scrollIntoView({block:'nearest'});
      return;
    }
    if (continuingTopic && prompt !== title) {
      const pane = scroller.getBoundingClientRect();
      const box = prompt.getBoundingClientRect();
      if (box.top < pane.top + 8 || box.bottom > pane.bottom - 44) scroller.scrollTop += box.top - pane.top - 12;
      return;
    }
    const offset = (title.closest('.wi-hybrid-stage') ?? title).getBoundingClientRect().top - scroller.getBoundingClientRect().top;
    if (offset < 8 || offset > scroller.clientHeight / 2) scroller.scrollTop += offset - 16;
  }, [screen, topicId, activeField?.id]);

  function choose(id: string, code: string, quiet = false) {
    answeredOrder.current = [...answeredOrder.current.filter(item => item !== id), id];
    const field = fields.find(item => item.id === id);
    const option = field?.options.find(item => item.code === code);
    if (field && option) setRecorded(`سُجّل · ${field.label} · ${id.endsWith(':partner') ? 'تفضيلي في الشريك' : 'عنّي'} · ${option.label}`);
    onChange({ ...explicit, [id]: [code] }, [id]);
    if (option && !quiet && choices[id]?.[0] !== code) feedback('selection');
  }

  function advance(nextChoices: Choices = choices, completedId = activeField?.id) {
    if (movingFrom.current || !activeField) return;
    const applicable = applicableFields(nextChoices);
    const nextInTopic = !editField && topic?.fields.find(field =>
      applicable.some(item => item.id === field.id) && !selected(field, nextChoices));
    setHistory(trail => [...trail, {fieldId: completedId, editing: true}]);
    // A member may answer another visible personality item while the first remains open.
    if (nextInTopic && nextInTopic.id === activeField.id) return;
    focusQuestion.current = true;
    backwards.current = false;
    movingFrom.current = true;
    if (sectionPrefix && editField) {
      const section = applicable.filter(field => field.id.startsWith(sectionPrefix));
      const next = section[section.findIndex(field => field.id === editField) + 1];
      if (next) {
        setForward([]);
        setVisit({fieldId: next.id, editing: true});
        return;
      }
    }
    const revisit = forward.findIndex(point => !point.fieldId || applicable.some(field => field.id === point.fieldId));
    if (revisit >= 0) {
      setVisit(forward[revisit]);
      setForward(forward.slice(revisit + 1));
    } else {
      setForward([]);
      setVisit({fieldId: (nextInTopic || nextQuestion(applicable, activeField.id, field => !selected(field, nextChoices)))?.id});
    }
  }

  function pickQuestion(field: Field) {
    if (disabled) return;
    setNavigatorOpen(false);
    if (field.id === activeField?.id) return;
    focusQuestion.current = true;
    previousTap.current = null;
    backwards.current = false;
    setHistory(trail => [...trail, {fieldId: activeField?.id, editing: Boolean(editField)}]);
    setForward([]);
    setRecorded('');
    setVisit({fieldId: field.id, editing: Boolean(selected(field, choices))});
  }

  function commitField(field: Field, code: string, shared = false) {
    if (disabled || movingFrom.current) return;
    if (field !== activeField && selected(field, choices)) {
      choose(field.id, code);
      return;
    }
    // In registration a chosen answer row holds for a breath, filled from the touch, before the
    // next question takes the screen; the answer is recorded as the hold ends.
    const hold = composed && !editField && !field.id.startsWith('personality:')
      && !document.documentElement.matches('[data-nf-motion=reduced]') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!hold) { recordField(field, code, shared); return; }
    movingFrom.current = true;
    setHolding({ id: field.id, code });
    feedback('selection');
    // Long enough to see the choice land (as in Muzz and iOS pickers), short enough not to wait on it.
    window.setTimeout(() => { movingFrom.current = false; setHolding(undefined); recordField(field, code, shared, true); }, 360);
  }

  function recordField(field: Field, code: string, shared: boolean, quiet = false) {
    const next = { [field.id]: [code] };
    answeredOrder.current = [...answeredOrder.current.filter(item => item !== field.id), field.id];
    if (shared && sharedPrompt && card && field === card.self) {
      next[card.partner.id] = [code];
      setRecorded(`سُجّل تفضيلك للترتيب المشترك · ${field.label}`);
      onChange({...explicit,...next}, Object.keys(next));
      if (!quiet && (savedChoices[field.id]?.[0] !== code || savedChoices[card.partner.id]?.[0] !== code)) feedback('selection');
    } else choose(field.id, code, quiet);
    if (editField) return;
    const resolved = resolvePartnerDefaults({...explicit, ...next}, {...savedChoices, ...next}, blocked);
    advance(resolved.choices, field.id);
  }

  const previousVisit = history.filter(point => fields.some(field => field.id === point.fieldId)).at(-1);
  function goBack() {
    if (!previousVisit) return;
    focusQuestion.current = true;
    previousTap.current = null;
    backwards.current = true;
    setForward(trail => [{fieldId: activeField?.id, editing: Boolean(editField)}, ...trail]);
    setRecorded('');
    setVisit(previousVisit);
    setHistory(history.slice(0, history.lastIndexOf(previousVisit)));
  }

  const stepBack = useRef(goBack);
  stepBack.current = goBack;
  const canStepBack = Boolean(previousVisit) && !disabled;
  useEffect(() => {
    if (!headerBack) return;
    const back = (event: Event) => { if (!canStepBack) return; event.preventDefault(); stepBack.current(); };
    window.addEventListener('wudayn:luna-back', back);
    return () => window.removeEventListener('wudayn:luna-back', back);
  }, [headerBack, canStepBack]);

  const previous = previousVisit && cards.find(item => assessmentFields(item).some(field => field.id === previousVisit.fieldId));
  function suggestionRow(item: Card) {
    const answer = selected(item.partner, choices);
    if (!answer || !selected(item.self, choices)) return null;
    return <PartnerRow allOptions={!currentPractical} key={item.partner.id} item={item} choices={choices} inferred={inferred.has(item.partner.id)}
      disabled={disabled} onChoose={code => choose(item.partner.id, code)}/>;
  }
  const canAdvance = editField && activeField && selected(activeField, choices);
  // In registration the shared answer stands; a different wish for the partner stays reachable from «لوحتك» and the review.
  const splitChoice = jointPrompt && card && !headerBack && <button type="button" className="wi-link" disabled={disabled}
    onClick={() => setSeparateFor(card.self.id)}>أختار لنفسي ولشريكي بشكل مختلف</button>;
  const helpFor = (field: Field) => onChoiceHelp
    ? <ChoiceHelp request={onChoiceHelp} field={field} onChoose={code => commitField(field, code, Boolean(sharedPrompt))}
        shared={Boolean(sharedPrompt)} disabled={disabled} secondary={splitChoice}/>
    : splitChoice && <div className="wi-question-tools">{splitChoice}</div>;
  const otherExtracted = extracted.filter(field => !openingIds.has(field.id));
  const capturedChoice = (field: Field) => <ReviewChoice allOptions={!currentPractical} field={field} value={selected(field, choices)?.code}
    source={sourceOf(field)} side={openingSide(field)} onChoose={code => choose(field.id, code)} disabled={disabled}/>;
  const suggestionsReview = capturedCount > 0 ? <details key={card ? 'suggestions' : 'review-suggestions'} className="wi-hybrid-captured-review">
      <summary><span>راجع الإجابات من كلامك ({number.format(capturedCount)})</span><ChevronDown size={17} aria-hidden="true"/></summary>
      {openingTurnId && openingIds.size > 0 && <OpeningCounts progress={progress} proposed={openingIds.size} total={fields.length}/>}
      <OpeningWords text={openingText} fields={fields} highlights={highlights} proposals={aiProposals} saved={savedChoices}
        disabled={disabled} onChoose={choose} renderChoice={id => capturedChoice(extracted.find(field => field.id === id)!)}/>
      {otherExtracted.length > 0 && <div className="wi-hybrid-review-fields">
        {highlights.length > 0 && <strong className="wi-opening-later-title">من بقية الحوار</strong>}
        {otherExtracted.map(field => <div key={field.id} className="wi-extracted-answer" data-corrected={!wasCaptured(field) || undefined}>{capturedChoice(field)}
          {wasCaptured(field) && <details className="wi-hybrid-evidence"><summary>من كلامك</summary>
            {aiProposals.find(p => p.id === field.id)?.evidence.filter(e => !e.turnId.startsWith('context:')).map(e => <q key={e.turnId + e.quote}>{e.quote}</q>)}
          </details>}
          {!wasCaptured(field) && <small>اختيارك المحفوظ يختلف عن الاقتراح</small>}
        </div>)}
      </div>}
      {card && pendingSuggestions.length > 0 && <button type="button" className="wi-link" disabled={disabled} onClick={event => {
        onChange(explicit, pendingSuggestions.map(field => field.id));
        event.currentTarget.closest('details')?.removeAttribute('open');
        heading.current?.focus({preventScroll:true});
      }}>حفظ هذه الإجابات</button>}
    </details> : null;
  const questionEvidence = currentEvidence
    ? <p className="wi-question-evidence"><span>من كلامك</span><q>{currentEvidence}</q></p>
    : contextual && !savedArrangement && !confirmOwn
      ? <p className="wi-question-evidence"><span>{contextual.caption}</span><q dir="auto">{contextual.quote}</q></p>
      : null;
  const showChoiceCard = activeField && displayField && !savedArrangement && !confirmOwn;
  const openTraits = topic && personalityTopic && !editField
    ? topic.fields.filter(field => !selected(field, choices) || history.some(point => point.fieldId === field.id))
    : [];
  const summarized = composed
    ? (card && activeField === card.partner && !card.selfOnly && selected(card.self, choices) ? [card.self] : [])
    : topic && !personalityTopic ? topic.fields.filter(field =>
      field !== activeField && fields.includes(field) && selected(field, choices)) : [];
  const reviewHelp = !card && <>
    {completingUnavailable && <p className="wi-small" role="status">يمكنك مراجعة الإجابات ريثما يكتمل تحليل كلامك.</p>}
    {onClarify && !composed && <div className="wi-hybrid-secondary">
      <button type="button" className="wi-link" onClick={onClarify} disabled={disabled}>أبي أوضّح إجابتي</button>
    </div>}
  </>;
  const actions = (!card || canAdvance) && <div className="wi-hybrid-actions">
    <MotionPressButton type="button" className="wi-button wi-button-primary wi-wide"
      disabled={disabled || (!card && (available > 0 || completingUnavailable))}
      onClick={card ? () => advance() : () => onComplete(allSelected, [...inferred])}>
      {card ? 'متابعة' : composed ? 'هذا يمثّلني' : 'اعتماد إجاباتي'}{card ? <ArrowLeft size={17} aria-hidden="true"/> : <Check size={17} aria-hidden="true"/>}
    </MotionPressButton>
    {!composed && reviewHelp}
  </div>;
  // Luna's own words above the question: registration only, and never over a screen where she is already speaking.
  // The line is read as of arriving at the screen, so it holds still while the member answers on it.
  const unsaid = new Set([...pendingIds, ...implicitPartner]);
  const onScreen = activeField ? (topic && personalityTopic ? topic.fields : [activeField]) : [];
  const arriving = Object.fromEntries(Object.entries(choices).filter(([id]) => !onScreen.some(field => field.id === id)));
  const answeredHere = onScreen.filter(field => selected(field, choices) && !unsaid.has(field.id)).length;
  const voice = headerBack && composed && card && activeField && !editField && !confirmOwn && !savedArrangement && !historical && !manualCatalog
    ? lunaLine({
      name, gender, fields, activeId: onScreen[0].id, choices: arriving, excluded: unsaid, carried: capturedCount, remaining: available + answeredHere,
      themeTitles: assessmentTopics,
      themeOf: id => cards.find(item => assessmentFields(item).some(field => field.id === id))?.themeIndex,
      phraseOf: id => {
        const field = id.startsWith('preference:') && id.endsWith(':self') ? fields.find(item => item.id === id) : undefined;
        const option = field && selected(field, choices);
        // Quoted alone, a sentence drops the «وفي السكن:» lead it carries inside the portrait.
        return field && option ? portraitPhrase({ field, option, kind: 'self' }).replace(/^وفي [^:]+: /, '') : undefined;
      },
    }) : undefined;
  // Arriving at the review in registration, Luna first reads the member back on the night sky. Once per visit.
  const [revealSeen, setRevealSeen] = useState(false);
  const readingMirrors = headerBack && !historical && !manualCatalog ? traitMirrors(choices, gender, unsaid) : undefined;
  const readingLines = portraitOf(fields, choices, unsaid, []);
  const revealing = composed && headerBack && !card && !revealSeen && readingMirrors !== undefined && readingLines.length > 0;
  const editTraits = (domain: string) => {
    const field = fields.find(item => traitDomainOf(item.id) === domain);
    if (field) pickQuestion(field);
  };
  return <section className="wi-hybrid" data-composed={composed || undefined} data-registration={headerBack || undefined} aria-labelledby={headingId}>
    {!direct && (!composed || !card) && <LunaSessionSteps current={card ? 'اختياراتك' : 'المراجعة'}/>}
    {lunaNotes && !card && <button type="button" className="wi-luna-notes-row" aria-haspopup="dialog" onClick={lunaNotes.open}>
      <img src="/brand/wudayn-emblem-v2.png" width="16" height="19" alt=""/>
      <span><strong>ملاحظات لونا</strong><small>{lunaNotes.summary}{lunaNotes.pending ? ' · تحتاج مراجعتك' : ''}</small></span>
      {lunaNotes.pending && <i className="wi-luna-notes-dot" aria-hidden="true"/>}
      <ChevronDown size={15} aria-hidden="true"/>
    </button>}
    {activeField && <div className="wi-question-route" data-active-field={activeField.id}>
      {headerBack && card && <h1 id={headingId} ref={heading} tabIndex={-1} className="wi-route-title">{topic?.title ?? activeField.label}</h1>}
      <span className="wi-route-actions">
      {lunaNotes && <button type="button" className="wi-route-notes" aria-haspopup="dialog"
        aria-label={`ملاحظات لونا، ${lunaNotes.summary}${lunaNotes.pending ? '، تحتاج مراجعتك' : ''}`} onClick={lunaNotes.open}>
        <img src="/brand/wudayn-emblem-v2.png" width="18" height="21" alt=""/>{lunaNotes.pending && <i aria-hidden="true"/>}
      </button>}
      <button type="button" className="wi-question-route-trigger" aria-haspopup="dialog" aria-expanded={navigatorOpen}
        onClick={event => {
          event.currentTarget.focus({preventScroll: true});
          setNavigatorOpen(true);
        }}>
        <span className="wi-topic-position"><strong>{topicTitle}</strong>
          {!composed && <small>{number.format(topicReviewed)} من {number.format(topicFields.length)} إجابة راجعتها</small>}
        </span>
        <span className="wi-question-count">كل الأسئلة<ChevronDown size={15} aria-hidden="true"/></span>
      </button>
      </span>

      {navigatorOpen && <Sheet title="كل الأسئلة" className="wi-context-sheet wi-question-sheet" localBack swipeToDismiss
        onClose={() => setNavigatorOpen(false)}>
        <p className="wi-route-overview">
          متبقي {number.format(available)} من {number.format(fields.length)} سؤالًا
          {composed && <small>{topicTitle} · {number.format(topicReviewed)} من {number.format(topicFields.length)} إجابة راجعتها</small>}
        </p>
        <div className="wi-context-sheet-body" ref={questionList}>
          <div className="wi-question-topics" aria-label="موضوعات التوافق والشخصية">
            {navigationGroups.map(({label, themeIndex, questions}) => <details key={themeIndex} className="wi-question-topic"
              data-current-topic={card?.themeIndex === themeIndex || undefined} open={card?.themeIndex === themeIndex}>
              <summary><strong>{label}</strong><span><span className="mi-sr-only">عدد الأسئلة</span><bdi>{number.format(questions.length)}</bdi><ChevronDown size={15} aria-hidden="true"/></span></summary>
              <ol aria-label={label}>
                {questions.map(field => {
                  const answer = selected(field, choices);
                  const source = sourceOf(field) ?? (implicitPartner.has(field.id) ? 'اقتراح من إجابتك' : undefined);
                  return <li key={field.id}><button type="button" disabled={disabled} data-question-id={field.id}
                    aria-current={activeField.id === field.id ? 'step' : undefined} data-complete={Boolean(answer) || undefined} onClick={() => pickQuestion(field)}>
                    <span className="wi-question-marker" aria-hidden="true">{number.format(fields.indexOf(field) + 1)}</span>
                    <span className="wi-question-name"><strong>{field.label} · {perspective(field)}</strong>
                      {answer ? <small>{source ? source + ' · ' : ''}{answer.label}</small> : <span className="mi-sr-only">لم تُجب بعد</span>}
                    </span>
                    {answer ? <Check size={15} aria-hidden="true"/> : <ArrowLeft size={15} aria-hidden="true"/>}
                  </button></li>;
                })}
              </ol>
            </details>)}
          </div>
          {onClarify && <button type="button" className="wi-link wi-correct-introduction" disabled={disabled}
            onClick={() => { setNavigatorOpen(false); onClarify(); }}>توضيح كلامي مع لونا</button>}
        </div>
      </Sheet>}
    </div>}
    <div className="wi-hybrid-stage" data-back={backwards.current || undefined} data-assessment-topic={topicId}>
      {previousVisit && !headerBack && <div className="wi-step-nav">
        <button type="button" className="wi-link" data-nf-back="local" onClick={goBack} disabled={disabled}><ArrowRight size={15} aria-hidden="true"/> السابق</button>
        {editField && <span>تعديل إجابتك</span>}
      </div>}
      {!(headerBack && card) && <h1 id={headingId} ref={heading} tabIndex={-1}>{card ? topic?.title ?? activeField?.label ?? card.self.label : composed ? 'هذي صورتك كما رسمتها' : 'راجع إجاباتك'}</h1>}
      {card && <small role="status" className="wi-hybrid-recorded" data-echo>{recorded}</small>}
      {voice && <LunaSays key={voice.text} line={voice} disabled={disabled} onCorrect={voice.domain ? () => editTraits(voice.domain!) : undefined}/>}
      {summarized.some(field => !(confirmOwn && field === card?.partner)) && <div className="wi-topic-answers" aria-label="اختياراتك في هذا الموضوع">
        {summarized.filter(field => !(confirmOwn && field === card?.partner)).map(field => <button type="button" className="wi-topic-answer" key={field.id} disabled={disabled}
          data-answer-id={field.id} onClick={() => pickQuestion(field)}>
          <span><small>{capturedPartner && field === card?.partner
            ? 'تفضيلك في الشريك من كلامك'
            : <>{field.label} · {perspective(field)}{sourceOf(field) && ' · ' + sourceOf(field)}</>}</small>
            <strong>{selected(field, choices)?.label}</strong></span>
          <Pencil aria-hidden="true" size={15}/>
        </button>)}
      </div>}
      {retainSelf && !savedArrangement && !summarized.includes(card.self) && <p className="wi-self-echo" data-suggested={pendingIds.has(card.self.id) || undefined}>
        {pendingIds.has(card.self.id) ? <span>في حياتي · اقتراح لونا</span> : <span><Check size={15} aria-hidden="true"/> اختياري عن نفسي</span>}
        <strong>{selfAnswer.label}</strong>
      </p>}
      {capturedPartner && card && (confirmOwn || !summarized.includes(card.partner)) && (confirmOwn
        // Luna says what she understood, in a sentence, with the member's own words as the reason.
        ? <div className="wi-luna-understood" data-carry-forward>
          <span className="wi-speaker"><img src="/brand/wudayn-emblem-v2.png" width="18" height="21" alt=""/>لونا</span>
          <p>فهمت من كلامك أن اللي تتمناه في شريكك <strong>{capturedPartner.label}</strong></p>
          {partnerEvidence && <q dir="auto">{partnerEvidence}</q>}
          {summarized.includes(card.partner) && <button type="button" className="wi-luna-correct" disabled={disabled} data-answer-id={card.partner.id}
            onClick={() => pickQuestion(card.partner)}><Pencil aria-hidden="true" size={13}/> مو دقيق؟ عدّلها</button>}
          <p className="wi-luna-ask">وأنت، هل هذا اختيارك لنفسك أيضًا؟</p>
        </div>
        : <p className="wi-self-echo" data-suggested><span>تفضيلك في الشريك من كلامك</span><strong>{capturedPartner.label}</strong></p>)}
      {(!composed || !showChoiceCard) && questionEvidence}
      {card ? <div className="wi-hybrid-card" onClickCapture={event => {
        if (!event.detail || !(event.target as Element).closest('.wi-hybrid-option, .wi-answer-segment')) return;
        const previous = previousTap.current;
        const at = performance.now();
        if (previous && at - previous.at < 350 && Math.abs(event.clientX - previous.x) < 8 && Math.abs(event.clientY - previous.y) < 8) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        previousTap.current = {x:event.clientX, y:event.clientY, at};
      }}>
        {savedArrangement && card && <div className="wi-saved-arrangement">
          <p>{sharedDecisionLabel(sharedTopic!,savedArrangement.code,savedArrangement.label)}</p>
          <MotionPressButton type="button" className="wi-button wi-button-primary" disabled={disabled} onClick={()=>commitField(card.partner,savedArrangement.code)}>أعتمد هذا الترتيب لنا</MotionPressButton>
        </div>}
        {confirmOwn && card && <div className="wi-saved-arrangement" data-reply>
          <MotionPressButton type="button" className="wi-button wi-button-primary" disabled={disabled} onClick={() => commitField(card.self, confirmOwn.code)}>{sharedTopic === 'children_plan' && confirmOwn.code === 'A' ? 'الإنجاب ضمن خطتي أيضًا' : 'أعتمد هذا الاختيار لنفسي أيضًا'}</MotionPressButton>
          <button type="button" className="wi-link" disabled={disabled} onClick={() => setSeparateFor(card.self.id)}>أختار لنفسي بشكل مختلف</button>
        </div>}
        {openTraits.length > 0 ? <div className="wi-topic-traits">{openTraits.map(field =>
          <ChoiceCard allOptions={!currentPractical} key={field.id} field={field} value={selected(field, choices)?.code} disabled={disabled}
            onChoose={code => commitField(field, code)} compact composed={composed}
            help={!composed || field === (openTraits.find(item => !selected(item, choices)) ?? openTraits[0]) ? helpFor(field) : undefined}
            evidence={field === activeField ? questionEvidence : null}/>)}</div>
          : showChoiceCard && <ChoiceCard allOptions={!currentPractical} key={activeField.id} shared={Boolean(sharedPrompt)} field={displayField} value={holding?.id === activeField.id ? holding.code : selected(activeField, choices)?.code}
          onChoose={code => commitField(activeField, code, Boolean(sharedPrompt))} disabled={disabled}
          compact={card.personality.includes(activeField)} help={helpFor(activeField)} composed={composed}
          evidence={composed ? questionEvidence : null}/>}
        {savedArrangement && splitChoice && <div className="wi-question-tools">{splitChoice}</div>}
      </div> : <>
        {composed && <PortraitClosing gender={gender} total={fields.length} name={headerBack ? name : undefined}
          mirrors={readingMirrors}
          onEditTrait={disabled ? undefined : editTraits}
          lines={portraitOf(fields, choices, unsaid, [])}/>}
        <p className="wi-lead">{composed ? 'أي سطر ما يمثّلك، عدّله من إجاباتك تحت.' : 'تقدر تراجع أي إجابة وتعدّلها قبل الاعتماد.'}</p>
        {/* One list holds everything to check: what Luna heard for the profile, then every answer by phase. */}
        <div className="wi-hybrid-review">
          <AnswerList fields={fields} choices={choices} preview={preview} inferred={implicitPartner}
            groups={composed ? reviewGroups : undefined} lead={composed ? reviewOptions : undefined} tail={composed ? reviewExtras : undefined}
            sourceOf={sourceOf} onChoose={choose} disabled={disabled}/>
        </div>
        {!composed && <>
          <AssessmentReview review={assessmentReview} disabled={disabled} onKept={() => heading.current?.focus({preventScroll:true})} edit={id => {
            const field = fields.find(item => item.id === id);
            if (field) pickQuestion(field);
          }}/>
          {reviewOptions}
          <div className="wi-summary-notes">
            {suggestionsReview}
            {reviewExtras}
          </div>
        </>}
      </>}
    </div>
    {previous && (!card || previous.themeIndex === card.themeIndex) && !previous.selfOnly && inferred.has(previous.partner.id) && suggestionRow(previous)}
    {card && composed && <PortraitCard chapter={card.themeIndex} gender={gender} total={fields.length} disabled={disabled}
      lines={portraitOf(fields, choices, new Set([...pendingIds, ...implicitPartner]), answeredOrder.current)}
      onEdit={id => { const field = fields.find(item => item.id === id); if (field) pickQuestion(field); }}/>}
    {composed && reviewHelp}
    {revealing && <LunaReveal lines={readingLines} gender={gender} name={name} mirrors={readingMirrors ?? []}
      onDone={() => { setRevealSeen(true); window.requestAnimationFrame(() => heading.current?.focus({preventScroll:true})); }}/>}
    {revealing ? null : actionRegion ? createPortal(actions, actionRegion) : !composed && actions}
    {card && (notesRegion === undefined ? suggestionsReview : notesRegion ? createPortal(suggestionsReview, notesRegion) : null)}
  </section>;
}
