import { CriteriaQuestion as Mode, CriteriaFeedback, targetMode } from './CriteriaQuestion';
import { familyContext } from './familyContext';
import { feedback } from '../feedback/haptics';
import { useId, useLayoutEffect, useRef, useState, type ReactNode, type FocusEvent } from "react";
import { BookOpen, Check, ChevronLeft, ChevronRight, Clock3, Heart, Home, LockKeyhole, UserRound, Users, type LucideIcon } from "../BrandIcons";
import { hobbySuggestions, cleanHobby, maxHobbies, maxHobbyLength, languageOptions, languageOpennessLabels, validPartnerCriteria, polygynyLabels, religiousAffiliationLabels, prayerPracticeLabels, marriageTimelineLabels, meetingPreferenceLabels, type MarriageBasics, type PartnerCriteria, type RangeCriterion } from "../compatibility/marriage";
import { personalityQuestionsFor, personalityVersion } from "../compatibility/personality";
import { normalizeNationality } from "../compatibility/model";
import { arabicNumber, latinDigits } from "./draft";
import "./marriage-fields.css";
import "./marriage-choice-groups.css";
import "./scenario-experience.css";
import { SelfAppearanceFields, AppearanceCriteriaFields } from "./AppearanceFields";
import { dressStyles, dressFlexibilities } from "../compatibility/appearance";
import { SheetChoiceSelect as ChoiceSelect } from "../ui/SheetChoiceSelect";
import { educationOptions, educationShortcuts, professionOptions, professionShortcuts, nationalityChoices, nationalityChoicesFor, numericOptions } from "../profile/profileOptions";
import { marriagePlanKeys, marriagePlanLabel, marriagePlanQuestions } from '../compatibility/marriagePlans';
import { AnswerScale } from "../interview/AnswerScale";

export const maritalLabels = { never_married: "لم يسبق الزواج", divorced: "مطلّق / مطلّقة", widowed: "أرمل / أرملة", married: "متزوج حاليًا" };
export const tribalLabels = { tribal: "قبلي", non_tribal: "غير قبلي", prefer_not_to_say: "أفضل عدم الإفصاح" };
export const smokingLabels = { never: "لا أستخدم أيًا منها", cigarettes: "سجائر", vape: "فيب", shisha: "شيشة", sometimes: "أدخّن أحيانًا", yes: "أدخّن" };
const optionalNumber = (value: string) => {
  const parsed = value.trim() ? Number(latinDigits(value)) : undefined;
  return parsed !== undefined && Number.isFinite(parsed) ? parsed : undefined;
};
const heightOptions = numericOptions(120, 230, 'سم');
const weightOptions = numericOptions(35, 250, 'كجم');
const childrenOptions = numericOptions(0, 20).map(option => option.value === '0' ? { ...option, label: 'دون أبناء' } : option);

function NumberField({label,unit,value,min,max,onChange,required=false,placeholder}: {label:string;unit?:string;value?:number;min:number;max:number;onChange:(value:number|undefined)=>void;required?:boolean;placeholder?:string}) {
  return <label className="wd-number-field"><span>{label}{unit&&<small>{unit}</small>}</span><input type="number" inputMode="numeric" min={min} max={max} step={1} value={value??''} required={required} placeholder={placeholder??'—'} onChange={event=>onChange(optionalNumber(event.target.value))}/></label>;
}

function Group({ title, note, children, open = false, icon: Icon, summary, activeSection }: { title: string; note: string; children: ReactNode; open?: boolean; icon: LucideIcon; summary?: string; activeSection?: string }) {
  if (activeSection && activeSection !== title) return null;
  return <details className="nf-marriage-group" data-section={title} open={Boolean(activeSection) || open || undefined}><summary><span className="nf-marriage-emblem"><Icon size={20} strokeWidth={1.5} aria-hidden="true" /></span><span className="nf-marriage-summary"><strong>{title}</strong><small>{summary || note}</small></span><span className="nf-marriage-open"><ChevronLeft size={16} aria-hidden="true" /></span></summary><div className="nf-marriage-content">{children}</div></details>;
}

function Choices<T extends string>({ title, value, labels, onChange, required = false }: { required?: boolean; title: string; value?: T; labels: Partial<Record<T, string>>; onChange: (value: T | undefined) => void }) {
  const id = useId();
  return <fieldset className="nf-detail-choices"><legend id={id}>{title}</legend><div role="group" aria-labelledby={id}>
    {(Object.keys(labels) as T[]).map(key => <button type="button" key={key} aria-pressed={key === value} onClick={event => {
      const next = !required && key === value ? undefined : key;
      const shouldAcknowledge = next !== value && event.currentTarget.closest('.nf-marriage-fields[data-slideshow]');
      onChange(next);
      if (shouldAcknowledge) feedback('selection');
    }}><span>{labels[key]}</span><i aria-hidden="true">{key === value && <Check size={13}/>}</i></button>)}
  </div></fieldset>;
}

const childrenWords: Record<string, string> = { '0': 'دون أبناء', '1': 'واحد', '2': 'اثنان', '3': 'ثلاثة', '4': 'أربعة' };
/** The usual counts as a list; larger families pick from the rest. Zero is an explicit answer. */
function ChildrenCountChoices({ value, required, onChange }: { value?: number; required: boolean; onChange: (value: number | undefined) => void }) {
  const listed = value !== undefined && value <= 4 ? String(value) : undefined;
  return <>
    <Choices title="عدد الأبناء" required={required} value={listed} labels={childrenWords} onChange={count => onChange(count === undefined ? undefined : Number(count))}/>
    <ChoiceSelect label="عدد أكبر" value={value !== undefined && value > 4 ? String(value) : ''} placeholder="أكثر من أربعة"
      options={childrenOptions.filter(option => Number(option.value) > 4)} searchable={false} onChange={count => onChange(optionalNumber(count))}/>
  </>;
}

function LanguageFields({ value, fields, ask = () => true, inline = false, required, onChange }: {
  ask?: (key: DetailQuestion) => boolean;
  /** On its own screen the answer is a short list rather than a picker. */
  inline?: boolean;
  value: MarriageBasics;
  fields?: (keyof MarriageBasics)[];
  required: boolean;
  onChange: (patch: Partial<MarriageBasics>) => void;
}) {
  const spoken = value.spokenLanguages ?? [];
  const preferred = value.preferredLanguage;
  const preferredAllowed = Boolean(preferred && (!required || spoken.includes(preferred)));
  const showSpoken = ask('languages') && (!fields || fields.includes('spokenLanguages'));
  const showPreferred = ask('languages') && (!fields || fields.includes('preferredLanguage') || (required && showSpoken && !preferredAllowed));
  const showOpenness = ask('languageOpenness') && (!fields || fields.includes('languageOpenness'));
  const visibleLanguages = [...new Set([...languageOptions.slice(0, 2), ...spoken])];
  const additionalLanguages = languageOptions.filter(language => !visibleLanguages.includes(language));
  const preferredOptions = required && spoken.length ? spoken : languageOptions;

  function toggleSpoken(language: string) {
    const next = spoken.includes(language) ? spoken.filter(item => item !== language) : [...spoken, language];
    const removedPreferred = preferred === language && !next.includes(language);
    onChange({
      spokenLanguages: next,
      preferredLanguage: (removedPreferred ? undefined : preferred) ?? (required && next.length === 1 ? next[0] : undefined),
    });
  }

  return <>
    {showSpoken && <fieldset className="nf-language-options">
      <legend>اللغات التي تتحدثها</legend>
      <div className="nf-language-chips">
        {visibleLanguages.map(language => <label key={language}>
          <input type="checkbox" checked={spoken.includes(language)} onChange={() => toggleSpoken(language)}/>
          {required && <span className="nf-language-mark" aria-hidden="true">{spoken.includes(language) && <Check size={12}/>}</span>}
          <span>{language}</span>
          {!required && spoken.includes(language) && <Check size={14} aria-hidden="true"/>}
        </label>)}
      </div>
      {additionalLanguages.length > 0 && <ChoiceSelect label="إضافة لغة" value="" placeholder="لغات أخرى"
        options={additionalLanguages.map(language => ({value:language,label:language}))} onChange={toggleSpoken}/>}
    </fieldset>}
    {showPreferred && (!required || !showSpoken || spoken.length > 0 || preferred) && (
      required && spoken.length === 1 && preferred === spoken[0]
        ? <p className="nf-language-value"><span>لغة التواصل المفضّلة</span><strong>{preferred}</strong></p>
        : <ChoiceSelect label="لغة التواصل المفضّلة" value={preferredAllowed ? preferred ?? '' : ''} placeholder="اختر اللغة"
          options={preferredOptions.map(language => ({value:language,label:language}))} searchable={preferredOptions.length > 5}
          required={required} allowClear={!required} onChange={language => onChange({preferredLanguage:language || undefined})}/>
    )}
    {showOpenness && inline && <Choices title="عند اختلاف اللغة" required={required} value={value.languageOpenness} labels={languageOpennessLabels}
      onChange={languageOpenness => onChange({languageOpenness})}/>}
    {showOpenness && !inline && <ChoiceSelect label="عند اختلاف اللغة" value={value.languageOpenness ?? ''} placeholder="ما الذي يناسبك؟"
      options={Object.entries(languageOpennessLabels).map(([value,label]) => ({value,label}))} searchable={false}
      required={required} allowClear={!required} onChange={choice => onChange({languageOpenness:(choice || undefined) as MarriageBasics['languageOpenness']})}/>}
  </>;
}

/** One question of the personal details, shown on its own screen during registration. */
export type DetailQuestion = 'body'|'skinTone'|'dress'|'languages'|'languageOpenness'|'nationality'|'tribal'|'marriageTimeline'|'meetingPreference'|'maritalStatus'|'polygynyPreference'|'childrenCount'|'smoking'|'hobbies'|'religiousAffiliation'|'prayerPractice'|'plans';

export function MarriageBasicsFields({ lunaAnswers, value = {}, gender, onChange, sensitiveAllowed = true, required = false, activeSection, skinRequired = false, eligibilityOnly = false, fields, question }: { lunaAnswers?: Readonly<Record<string, string>>; question?: DetailQuestion | DetailQuestion[]; fields?: (keyof MarriageBasics)[]; eligibilityOnly?: boolean; activeSection?: string; skinRequired?: boolean; required?: boolean; value?: MarriageBasics; gender?: string; onChange: (value: MarriageBasics) => void; sensitiveAllowed?: boolean }) {
  const [reveal, setReveal] = useState<string | null>(null);
  function revealMissing(event: FocusEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const groups: [string, boolean][] = [
      ['المظهر واللباس',value.heightCm !== undefined && value.weightKg !== undefined],
      ['اللغات والتواصل',Boolean(value.spokenLanguages?.length && value.preferredLanguage && value.languageOpenness)],
      ['الخلفية والعائلة',Boolean(value.nationality)],
      ['بداية تناسبك',Boolean(value.marriageTimeline && value.meetingPreference)],
      ['الزواج والتعدد',Boolean(value.maritalStatus && value.polygynyPreference && (!family.askWifeCount || value.currentWives))],
      ['الأبناء والعادات',value.childrenCount !== undefined && Boolean(value.smoking)],
    ];
    const title = groups.find(([, complete]) => !complete)?.[0] ?? groups[0][0];
    const root = event.currentTarget; setReveal(title);
    requestAnimationFrame(() => root.querySelector<HTMLElement>(`[data-section="${title}"] > summary`)?.focus());
  }
  const change = (patch: Partial<MarriageBasics>) => onChange({ ...value, ...patch });
  // Luna already asked about housing, household expenses and whether to have children:
  // those rows stay out of the plans, and their public form is offered from Luna's answers.
  const planRows = (['housingPlan','weddingStyle','expenseSharing','childrenTiming'] as const).filter(key =>
    !(key === 'housingPlan' && lunaAnswers?.housing_arrangement) && !(key === 'expenseSharing' && lunaAnswers?.financial_provision)
    && !(key === 'childrenTiming' && lunaAnswers?.children_plan === 'B'));
  // The wedding itself cannot come before the first formal step the member gave Luna.
  const formalStep = lunaAnswers?.marriage_timeline;
  const timelineChoices = Object.fromEntries(Object.entries(marriageTimelineLabels).filter(([key]) =>
    formalStep === 'C' ? !['within_3_months','three_to_six_months','six_to_twelve_months'].includes(key)
      : formalStep === 'B' ? !['within_3_months','three_to_six_months'].includes(key) : true)) as typeof marriageTimelineLabels;
  const family = familyContext(gender, value);
  const show = (field: keyof MarriageBasics) => !fields || fields.includes(field);
  // On a one-question screen the question itself is the page title.
  const ask = (key: DetailQuestion) => !question || (Array.isArray(question) ? question.includes(key) : question === key);
  const selfMaritalLabels = gender === "man" ? { never_married: "لم يسبق لي الزواج", divorced: "مطلّق", widowed: "أرمل", married: "متزوج حاليًا" } : { never_married: "لم يسبق لي الزواج", divorced: "مطلّقة", widowed: "أرملة" };
  const pluralMarriageLabels = gender === "woman" ? { not_open: "لا أقبل التعدد", open_to_discussion: "منفتحة على النقاش", open: "منفتحة على التعدد", prefer_not_to_say: "أفضل مناقشته لاحقًا" } : polygynyLabels;
  return <div className="nf-marriage-fields" data-slideshow={Boolean(activeSection) || undefined} data-question={Array.isArray(question) ? question.join(" ") : question} data-field="marriageBasics" tabIndex={-1} onFocus={revealMissing}>
    {!activeSection && !required && <p className="nf-detail-intro">اختر التفاصيل التي تود مشاركتها في ملفك.</p>}
    <Group activeSection={activeSection} title="خطط الحياة الزوجية" note="السكن، والمصاريف، وحفل الزواج، وتوقيت الإنجاب" icon={Home}>
      {activeSection ? <>
        {!question && <p className="wd-plan-intro">تقدر تضيف اللي تبي يظهر في ملفك. إجابات التوافق تبقى خاصة.</p>}
        {planRows.map(key => {
          const question = marriagePlanQuestions[key];
          const selected = marriagePlanLabel(key, value[key]) ? value[key] : undefined;
          return <ChoiceSelect key={key} label={question.label} sheetTitle={question.question} value={selected ?? ''}
            options={Object.entries(question.options).map(([value, label]) => ({ value, label }))}
            placeholder="اختياري" searchable={false} allowClear data-selected={Boolean(selected)}
            onChange={answer => change({ [key]: answer || undefined })}/>;
        })}
      </> : <>
        {planRows.map(key => <Choices key={key} title={marriagePlanQuestions[key].question} value={value[key]} labels={marriagePlanQuestions[key].options} onChange={answer => change({[key]:answer})}/>)}
        <small>سؤال توقيت الإنجاب لمن يرغب فيه؛ اتركه دون إجابة إن لم يكن مناسبًا لك.</small>
      </>}
    </Group>
    <Group activeSection={activeSection} title="المظهر واللباس" note="تفاصيل تختار مشاركتها" icon={UserRound} open={reveal === "المظهر واللباس" || (required && reveal === null)} summary={[value.heightCm && `${arabicNumber(value.heightCm)} سم`, value.weightKg && `${arabicNumber(value.weightKg)} كجم`, value.skinTone && 'درجة البشرة محددة'].filter(Boolean).join(' · ')}>
      {ask('body') && <div className="field-pair">{show('heightCm') && <NumberField label="الطول" unit="سم" value={value.heightCm} min={120} max={230} required={required} onChange={heightCm=>change({heightCm})}/>}
        {show('weightKg') && <NumberField label="الوزن" unit="كجم" value={value.weightKg} min={35} max={250} required={required} onChange={weightKg=>change({weightKg})}/>}</div>}
      <SelfAppearanceFields value={value} gender={gender} onChange={change} sensitiveAllowed={sensitiveAllowed && show('skinTone') && ask('skinTone')} showDress={!fields && !question} skinRequired={skinRequired} dressRequired={required} />
      {question === 'dress' && gender === 'woman' && <>
        <Choices title="لباسي الحالي" required={required} value={value.dressStyle} labels={Object.fromEntries(dressStyles.map(style => [style.value, style.label]))} onChange={dressStyle => change({ dressStyle })}/>
        <Choices title="موقفك من تغيير اللباس" required={required} value={value.dressFlexibility} labels={Object.fromEntries(dressFlexibilities.filter(option => !required || option.value !== 'prefer_not_to_say').map(option => [option.value, option.label]))} onChange={dressFlexibility => change({ dressFlexibility: dressFlexibility as MarriageBasics['dressFlexibility'] })}/>
        <small>الانفتاح على النقاش لا يعني الموافقة على التغيير. اختيارك يعود إليكِ.</small>
      </>}
    </Group>
    <Group activeSection={activeSection} title="اللغات والتواصل" note="اختر لغاتك وطريقة التواصل التي تناسبك." icon={BookOpen} open={reveal === "اللغات والتواصل"} summary={value.spokenLanguages?.join(' · ')}>
      <LanguageFields fields={fields} ask={ask} inline={question === 'languageOpenness' || (Array.isArray(question) && question.includes('languageOpenness'))} value={value} required={required} onChange={change}/>
    </Group>
    <Group activeSection={activeSection} title="الخلفية والعائلة" note="جزء من حكايتك" icon={Users} open={reveal === "الخلفية والعائلة"} summary={[value.nationality, value.tribalBackground && tribalLabels[value.tribalBackground]].filter(Boolean).join(' · ')}>
      {ask('nationality') && show('nationality') && <ChoiceSelect label="جنسيتك" value={value.nationality ?? ''} options={nationalityChoicesFor(gender)} onChange={nationality => change({ nationality: nationality || undefined })} placeholder="اختر الجنسية" required={required} allowClear={!required} />}
      {ask('nationality') && show('originCity') && <label>مدينة الأصل — اختياري<input value={value.originCity ?? ''} maxLength={80} onChange={event => change({originCity:event.target.value.trim() ? event.target.value : undefined})} placeholder="المدينة التي ترجع إليها بالأصل" /></label>}
      {ask('tribal') && (!fields || fields.includes('tribalBackground')) && sensitiveAllowed && <Choices title="الخلفية القبلية" required={required} value={value.tribalBackground} labels={required ? { tribal: tribalLabels.tribal, non_tribal: tribalLabels.non_tribal } : tribalLabels} onChange={tribalBackground => change({ tribalBackground, tribeName: undefined })} />}
      {ask('tribal') && (!fields || fields.includes('tribalBackground')) && sensitiveAllowed && value.tribalBackground === "tribal" && <label>اسم القبيلة — اختياري<input value={value.tribeName ?? ""} maxLength={80} onChange={e => change({ tribeName: e.target.value })} placeholder="أضفه فقط إن رغبت بإظهاره" /></label>}
    </Group>
    <Group activeSection={activeSection} title="بداية تناسبك" note="توقيت الزواج وطريقة اللقاء" icon={Clock3} open={reveal === "بداية تناسبك"} summary={value.marriageTimeline ? `الزواج ${marriageTimelineLabels[value.marriageTimeline]}` : value.meetingPreference ? 'تفضيل اللقاء محدد' : undefined}>
      {ask('marriageTimeline') && show('marriageTimeline') && <Choices title={gender === 'woman' ? 'متى تتمنين يتم الزواج نفسه إذا وجدتِ الشخص المناسب؟' : 'متى تتمنى يتم الزواج نفسه إذا وجدت الشخص المناسب؟'} required={required} value={value.marriageTimeline} labels={timelineChoices} onChange={marriageTimeline => change({ marriageTimeline })} />}
      {ask('meetingPreference') && show('meetingPreference') && <Choices title="كيف تفضّل ترتيب اللقاء والخطوة الرسمية؟" required={required} value={value.meetingPreference} labels={meetingPreferenceLabels} onChange={meetingPreference => change({ meetingPreference })} />}
    </Group>
    <Group activeSection={activeSection} title="الزواج والتعدد" note="وضعك الحالي وما تقبله مستقبلًا" icon={Heart} open={reveal === "الزواج والتعدد"} summary={[value.maritalStatus && maritalLabels[value.maritalStatus], value.currentWives && (value.currentWives === 1 ? 'زوجة واحدة' : value.currentWives === 2 ? 'زوجتان' : `${arabicNumber(value.currentWives)} زوجات`)].filter(Boolean).join(' · ')}>
      {ask('maritalStatus') && show('maritalStatus') && <Choices title="حالتي الاجتماعية الآن" required={required} value={value.maritalStatus} labels={selfMaritalLabels} onChange={maritalStatus => change({ maritalStatus, currentWives: maritalStatus === "married" ? value.currentWives : undefined })} />}
      {ask('maritalStatus') && family.askWifeCount && (show('currentWives') || show('maritalStatus')) && <div className="nf-family-disclosure"><label>عدد الزوجات حاليًا<select value={value.currentWives ?? ""} onChange={event => change({ currentWives: event.target.value ? Number(event.target.value) as MarriageBasics['currentWives'] : undefined })}><option value="">اختر العدد</option>{([1,2,3,4] as const).map(count=><option key={count} value={count}>{count === 1 ? "زوجة واحدة" : count === 2 ? "زوجتان" : count === 3 ? "ثلاث زوجات" : "أربع زوجات"}</option>)}</select></label><small>يظهر عدد الزوجات في ملفك.</small></div>}
      {!eligibilityOnly && ask('polygynyPreference') && <>
      {show('polygynyPreference') && <Choices title={gender === "woman" ? "موقفي من الزواج برجل متزوج أو التعدد لاحقًا" : "موقفي من التعدد مستقبلًا"} required={required} value={value.polygynyPreference} labels={pluralMarriageLabels} onChange={polygynyPreference => change({ polygynyPreference })} />}
      {gender==='woman' && value.polygynyPreference==='not_open' && <small>في «ترشيحات لك» يظهر فقط من لا زوجة له وصرّح بأنه لا يرغب في التعدد. يبقى «جميع الملفات» وطلبات التعارف أوسع.</small>}
      </>}
    </Group>
    <Group activeSection={activeSection} title="الأبناء والعادات" note="تفاصيل من حياتك اليومية" icon={Home} open={reveal === "الأبناء والعادات"} summary={[value.childrenCount !== undefined && (value.childrenCount ? `${arabicNumber(value.childrenCount)} أبناء` : 'دون أبناء'), value.smoking && smokingLabels[value.smoking]].filter(Boolean).join(' · ')}>
      {ask('childrenCount') && question && show('childrenCount') && <ChildrenCountChoices value={value.childrenCount} required={required} onChange={childrenCount => change({ childrenCount })}/>}
      {!question && show('childrenCount') && <ChoiceSelect label="عدد الأبناء" value={value.childrenCount === undefined ? '' : String(value.childrenCount)} options={childrenOptions} onChange={children => change({ childrenCount: optionalNumber(children) })} placeholder="اختر العدد" required={required} allowClear={!required} />}
      {ask('smoking') && show('smoking') && <Choices title="التدخين · ما الذي تستخدمه غالبًا؟" required={required} value={value.smoking} labels={{never:smokingLabels.never,cigarettes:smokingLabels.cigarettes,vape:smokingLabels.vape,shisha:smokingLabels.shisha,...(value.smoking==='yes'||value.smoking==='sometimes'?{[value.smoking]:smokingLabels[value.smoking]}:{})}} onChange={smoking => change({ smoking })} />}
      {ask('hobbies') && show('hobbies') && <HobbiesField value={value.hobbies} required={required} onChange={hobbies => change({ hobbies })}/>}
    </Group>
    {sensitiveAllowed ? <Group activeSection={activeSection} title="الدين في حياتي" note="معلومات حساسة، تختار مشاركتها أو تركها" icon={BookOpen} open={reveal === "الدين في حياتي"} summary={[value.religiousAffiliation && value.religiousAffiliation !== 'prefer_not_to_say' && religiousAffiliationLabels[value.religiousAffiliation], value.prayerPractice && value.prayerPractice !== 'prefer_not_to_say' && 'موقفك من الصلاة محدد'].filter(Boolean).join(' · ')}>
      {ask('religiousAffiliation') && <p className="nf-sensitive-note"><LockKeyhole size={16} aria-hidden="true"/><span>الإجابة اختيارية. تظهر في ملفك بموافقتك على المشاركة.</span></p>}
      {ask('religiousAffiliation') && <Choices title="المذهب" value={value.religiousAffiliation} labels={religiousAffiliationLabels} onChange={religiousAffiliation => change({ religiousAffiliation })} />}
      {ask('prayerPractice') && <Choices title="الصلاة في حياتي" value={value.prayerPractice} labels={prayerPracticeLabels} onChange={prayerPractice => change({ prayerPractice })} />}
    </Group> : !question && <p className="nf-sensitive-note"><LockKeyhole size={16} aria-hidden="true"/><span>أسئلة البشرة والخلفية القبلية والدين متاحة بعد موافقتك الاختيارية على معالجة المعلومات الحساسة. يمكنك المتابعة دونها.</span></p>}
    {!question && <small className="nf-detail-footnote">{required ? "يمكنك مراجعة أي اختيار قبل المتابعة." : "يمكنك تغيير اختياراتك أو إزالتها في أي وقت. اضغط الاختيار مرة أخرى لإزالته."}</small>}
  </div>;
}

function Range({ criterion, title, options, value, onChange }: { title: string; criterion:"height" | "weight"; options: ReturnType<typeof numericOptions>; value?: RangeCriterion; onChange: (value: RangeCriterion) => void }) {
  return <Mode reveals={criterion === "height" ? "الطول" : "الوزن"} criterion={criterion} title={title} value={value?.mode} onChange={mode => onChange(mode === "any" ? { mode } : { ...value, mode })}><div className="field-pair">
    <NumberField label={title + ' من'} value={value?.min} min={Number(options[0].value)} max={value?.max??Number(options.at(-1)!.value)} onChange={min=>onChange({...value,mode:targetMode(value?.mode),min})} placeholder="دون حد أدنى"/>
    <NumberField label={title + ' إلى'} value={value?.max} min={value?.min??Number(options[0].value)} max={Number(options.at(-1)!.value)} onChange={max=>onChange({...value,mode:targetMode(value?.mode),max})} placeholder="دون حد أعلى"/></div></Mode>;
}

export function PartnerCriteriaFields({ all = false, skip = [], onBasics, only, confirmedKeys = [], reviewing = false, feedback, value = {}, basics, gender, onChange, sensitiveAllowed = true, required = false }: { /** Adds a missing prerequisite (spoken languages) without leaving the criterion. */ onBasics?: (patch: Partial<MarriageBasics>) => void; /** Registration asks one criterion per screen; the stepper picks which. */ only?: keyof PartnerCriteria; /** Registration lists every criterion on one screen. */ all?: boolean; /** Criteria already answered elsewhere. */ skip?: (keyof PartnerCriteria)[]; required?: boolean; confirmedKeys?: string[]; reviewing?:boolean; feedback?:{criterion?:keyof PartnerCriteria;text:string} | null; value?: PartnerCriteria; basics?: MarriageBasics; gender?: string; onChange: (value: PartnerCriteria) => void; sensitiveAllowed?: boolean }) {
  const [initiallySaved] = useState(() => Object.keys(value).filter(key => validPartnerCriteria({[key]:value[key as keyof PartnerCriteria]}, basics)));
  const [showSaved, setShowSaved] = useState(false);
  // Once open, the language list stays while the member picks, rather than vanishing after the first one.
  const [addingLanguages] = useState(() => !basics?.spokenLanguages?.length);
  const saved = new Set([...initiallySaved,...confirmedKeys]);
  const show = (key:keyof PartnerCriteria) => only ? key === only : all ? !skip.includes(key) : !required || reviewing || showSaved || !saved.has(key) || !validPartnerCriteria({[key]:value[key]}, basics) || key === feedback?.criterion;
  const change = (patch: Partial<PartnerCriteria>) => onChange({ ...value, ...patch });
  const nationality = value.nationality;
  const selectedNationalities = nationality?.values ?? [];
  const listedNationality = (item: string) => selectedNationalities.some(saved => normalizeNationality(saved) === normalizeNationality(item));
  const nationalityScope = nationality?.mode === 'any' ? 'any'
    : nationality ? (nationality.exclude ? 'exclude' : 'include') : undefined;
  function selectNationalityScope(scope: 'any' | 'include' | 'exclude') {
    change({nationality: scope === 'any' ? {mode:'any'} : {
      mode: nationality?.mode === 'require' ? 'require' : 'prefer',
      values: selectedNationalities, exclude: scope === 'exclude',
    }});
  }

  return <CriteriaFeedback.Provider value={feedback ?? null}><div className="nf-marriage-fields nf-criteria-form" data-field="partnerCriteria" data-only={only} data-all={all || undefined} tabIndex={-1}>
    {!only && !all && required && !reviewing && saved.size > 0 && <button type="button" className="f-link" aria-expanded={showSaved} onClick={()=>setShowSaved(!showSaved)}>{showSaved?'عرض المتبقي فقط':'مراجعة المعايير المحفوظة'}</button>}
    {!only && !all && <div className="nf-detail-intro"><LockKeyhole size={19} strokeWidth={1.5} aria-hidden="true"/><p><strong>تفضيلاتك خاصة بك.</strong><span>ترشيحاتك تراعي شروطك الأساسية دائمًا. إذا قلّت عن ثلاثة، قد يظهر «ترشيح قريب» يختلف في تفضيل واحد. ويمكنك تصفّح بقية الملفات واختيار الطلبات التي تقبلها.</span></p></div>}
    {show('sharedLanguage') && <section className="nf-criteria-section"><h3>لغة مشتركة</h3>
      {show('sharedLanguage') && <Mode criterion="sharedLanguage" title="هل تشترط لغة مشتركة؟" value={value.sharedLanguage?.mode} onChange={mode => change({sharedLanguage:{mode}})}>
        <p>نبحث عن لغة واحدة على الأقل من اللغات التي تتحدثها.</p>
        {onBasics && addingLanguages ? <div className="nf-criterion-prereq"><small>أضف اللغات التي تتحدثها هنا، وتُحفظ في تفاصيلك أيضًا.</small>
              <LanguageFields value={basics ?? {}} fields={['spokenLanguages']} inline required={required} onChange={onBasics}/></div>
          : !basics?.spokenLanguages?.length && <p role="alert">أضف اللغات التي تتحدثها في تفاصيلك قبل حفظ هذا التفضيل.</p>}
      </Mode>}
    </section>}
    <section className="nf-criteria-section"><h3>الدراسة والعمل</h3>
      {([
        {key:'education', title:'المؤهل التعليمي للشريك', options:educationOptions, shortcuts:educationShortcuts, addLabel:'أضف مؤهلًا'},
        {key:'profession', title:'مجال عمل الشريك أو وضعه المهني', options:professionOptions, shortcuts:professionShortcuts, addLabel:'أضف مجال عمل'},
      ] as const).map(({key,title,options,shortcuts,addLabel}) => {
        if (!show(key)) return null;
        const rule = value[key];
        const selected = rule?.values ?? [];
        const visible = [...new Set([...shortcuts.map(option => option.value), ...selected])];
        const setChoices = (values:string[]) => change({[key]: {mode:targetMode(rule?.mode),values}});
        return <Mode reveals={key === 'education' ? 'المؤهلات' : 'المجالات'} criterion={key} key={key} title={title} value={rule?.mode}
          onChange={mode => change({[key]:mode === 'any' ? {mode} : {mode,values:selected}})}>
          <div className="nf-choice-shortcuts" role="group" aria-label={title}>
            {visible.map(option => <button type="button" key={option} aria-pressed={selected.includes(option)}
              aria-label={selected.includes(option) ? 'إزالة ' + option : option}
              onClick={() => setChoices(selected.includes(option) ? selected.filter(item => item !== option) : [...selected, option])}>
              {selected.includes(option) ? option : shortcuts.find(shortcut => shortcut.value === option)?.label ?? option}{selected.includes(option) && <span aria-hidden="true">×</span>}
            </button>)}
          </div>
          <ChoiceSelect label={addLabel} value="" placeholder="خيارات أخرى" options={options.filter(option => !selected.includes(option.value))}
            onChange={option => setChoices([...selected, option])}/>
        </Mode>;
      })}
    </section>
    <section className="nf-criteria-section"><h3>المظهر واللباس</h3>{show('height') && <Range criterion="height" title="الطول (سم)" options={heightOptions} value={value.height} onChange={height => change({ height })} />}{show('weight') && <Range criterion="weight" title="الوزن (كجم)" options={weightOptions} value={value.weight} onChange={weight => change({ weight })} />}<AppearanceCriteriaFields show={show} value={value} gender={gender} onChange={change} sensitiveAllowed={sensitiveAllowed} /></section>
    <section className="nf-criteria-section"><h3>من تتقبّله شريكًا؟</h3>
      {sensitiveAllowed && show('tribalBackground') && <Mode reveals="التفضيل" criterion="tribalBackground" title="هل تقبل شريكًا قبليًا أو غير قبلي؟" anyLabel="أقبل الحالتين" value={value.tribalBackground?.mode} onChange={mode => change({ tribalBackground: mode === "any" ? { mode } : { ...value.tribalBackground, mode } })}>
        <div className="nf-criterion-modes nf-criterion-targets" role="group" aria-label="من تقبل">
          {([['tribal','قبلي'],['non_tribal','غير قبلي'],['same_tribe','من نفس قبيلتي']] as const).map(([target,label]) => <button type="button" key={target}
            aria-pressed={value.tribalBackground?.target === target}
            disabled={target === 'same_tribe' && (basics?.tribalBackground !== "tribal" || !basics.tribeName?.trim())}
            onClick={() => change({ tribalBackground: { mode: targetMode(value.tribalBackground?.mode), target } })}>
            {label}{value.tribalBackground?.target === target && <Check size={12} aria-hidden="true"/>}
          </button>)}
        </div>
        <small>لاختيار «نفس قبيلتي»، أضف اسم القبيلة في تفاصيلك.</small>
      </Mode>}
      {show('nationality') && <Mode criterion="nationality" title="جنسية الشريك" value={nationality?.mode}
        onChange={mode => change({nationality:{...nationality,mode}})}
        controls={<div className="nf-choice-shortcuts" role="group" aria-label="الجنسيات التي أقبلها">
          {([
            ['any','أي جنسية'], ['include','جنسيات محددة'], ['exclude','أي جنسية ما عدا…'],
          ] as const).map(([scope,label]) => <button type="button" key={scope} aria-pressed={nationalityScope === scope}
            onClick={() => selectNationalityScope(scope)}>{label}{nationalityScope === scope && <Check size={14} aria-hidden="true"/>}</button>)}
        </div>}>
        {selectedNationalities.length > 0 && <div className="nf-choice-shortcuts" role="group" aria-label={nationality?.exclude ? 'الجنسيات المستثناة' : 'الجنسيات المختارة'}>
          {selectedNationalities.map(item => <button type="button" key={item} aria-pressed="true" aria-label={'إزالة '+item}
            onClick={() => change({nationality:{...nationality,mode:targetMode(nationality?.mode),values:selectedNationalities.filter(saved => saved !== item)}})}>
            {item}<span aria-hidden="true">×</span>
          </button>)}
        </div>}
        <ChoiceSelect label={nationality?.exclude ? 'استثنِ جنسية' : 'أضف جنسية'} value="" placeholder="ابحث واختر"
          options={nationalityChoices.filter(option => !listedNationality(option.value))} disabled={selectedNationalities.length >= 30}
          onChange={item => change({nationality:{...nationality,mode:targetMode(nationality?.mode),values:[...selectedNationalities,item]}})}/>
        <div className="nf-criterion-modes nf-nationality-importance" role="group" aria-label="أهمية جنسية الشريك">
          {(['prefer','require'] as const).map(mode => <button type="button" key={mode} aria-pressed={nationality?.mode === mode}
            onClick={() => change({nationality:{...nationality,mode}})}>
            {mode === 'prefer' ? 'أفضل' : 'شرط أساسي'}{nationality?.mode === mode && <Check size={12} aria-hidden="true"/>}
          </button>)}
        </div>
      </Mode>}
    </section>
    <section className="nf-criteria-section"><h3>الحياة السابقة والعادات</h3>
      {show('maritalStatus') && <Mode reveals="الحالات" criterion="maritalStatus" title="الحالة الاجتماعية" value={value.maritalStatus?.mode} onChange={mode => change({ maritalStatus: mode === "any" ? { mode } : { ...value.maritalStatus, mode } })}>
        <p>اختر الحالات التي تناسبك:</p><div className="nf-criterion-checks">{(Object.keys(maritalLabels) as Array<keyof typeof maritalLabels>).filter(status=>status !== 'married' || gender === 'woman').map(status => <label key={status}><input type="checkbox" checked={value.maritalStatus?.values?.includes(status) ?? false} onChange={e => change({ maritalStatus: { mode: targetMode(value.maritalStatus?.mode), values: e.target.checked ? [...(value.maritalStatus?.values ?? []), status] : value.maritalStatus?.values?.filter(v => v !== status) } })} />{maritalLabels[status]}</label>)}</div>
        {gender === 'woman' && <small>يسري اختيار «لا أقبل التعدد» تلقائيًا على الترشيحات الجديدة حتى إذا تركتِ الحالة الاجتماعية مفتوحة.</small>}
      </Mode>}
      {show('children') && <Mode criterion="children" title="وجود أبناء" value={value.children?.mode} onChange={mode => change({ children: mode === "any" ? { mode } : { target: "none", ...value.children, mode } })}><p>أفضل أن يكون الطرف الآخر دون أبناء.</p></Mode>}
      {show('smoking') && <Mode criterion="smoking" title="التدخين" value={value.smoking?.mode} onChange={mode => change({ smoking: mode === "any" ? { mode } : { target: "never", mode } })}><p>أفضل شريكًا لا يدخّن.</p></Mode>}
    </section>
    {!only && !sensitiveAllowed && <p className="nf-sensitive-note"><LockKeyhole size={16} aria-hidden="true"/><span>{required ? 'تفضيلات البشرة والخلفية القبلية تحتاج موافقتك على معالجة المعلومات الحساسة في «تفاصيلك» لإكمال التسجيل.' : 'تفضيلات البشرة والخلفية القبلية تحتاج موافقتك على معالجة المعلومات الحساسة.'}</span></p>}
  </div></CriteriaFeedback.Provider>;
}

export function PersonalityFields({ initialField, version = personalityVersion, answers, onChange, registration = false, remainingOnly = false, required = false }: { initialField?:string; version?: "personality-v1" | "personality-v2"; answers: Record<string, string>; onChange: (value: { personalityAnswers: Record<string, string>; personalityVersion: "personality-v1" | "personality-v2" }) => void; registration?: boolean; remainingOnly?: boolean; required?: boolean }) {
  const personalityQuestions = personalityQuestionsFor(version);
  const [requestedIndex, setIndex] = useState(() => {
    const requested=personalityQuestions.findIndex(q=>initialField && [q.id,q.title,q.prompt].includes(initialField));
    return requested>=0 ? requested : Math.max(0,personalityQuestions.findIndex(q=>!q.options.some(o=>o.code===answers[q.id])));
  });
  const completedHere = useRef(new Set<string>());
  const positions = personalityQuestions.flatMap((q,i) => !remainingOnly || completedHere.current.has(q.id) || !q.options.some(o=>o.code===answers[q.id]) ? [i] : []);
  const index = positions.includes(requestedIndex) ? requestedIndex : positions[0] ?? 0;
  const position = positions.indexOf(index);
  const title = useRef<HTMLLegendElement>(null), previous = useRef(index);
  const card = useRef<HTMLFieldSetElement>(null), prompt = useRef<HTMLParagraphElement>(null);
  const question = personalityQuestions[index];
  const answered = question.options.some(option => option.code === answers[question.id]);
  const count = personalityQuestions.filter(q => q.options.some(o => o.code === answers[q.id])).length;
  const firstMissing = personalityQuestions.findIndex(q => !q.options.some(option => option.code === answers[q.id]));
  useLayoutEffect(() => { if (previous.current !== index) { previous.current = index; (registration ? prompt.current : title.current)?.focus({ preventScroll: true }); if (registration) card.current?.scrollIntoView({ block: 'start', behavior: 'instant' }); } }, [index, registration]);
  function answer(value: string) { if (required && !value) return; completedHere.current.add(question.id); const next = { ...answers }; if (value) next[question.id] = value; else delete next[question.id]; onChange({ personalityAnswers: next, personalityVersion: version }); }
  const privacy = <div className="nf-detail-intro"><LockKeyhole size={19} strokeWidth={1.5} aria-hidden="true"/><p><strong>كن أنت. لا توجد إجابة مثالية.</strong><span>{version === 'personality-v1' ? 'لا ننشر اختياراتك الفردية. نعرض للطرف الآخر ملخصًا مجمعًا لتشابه إجاباتكما ونقاطًا للنقاش.' : 'تظهر لك قراءة لكل محور بعد إكمال عباراته.'}</span></p></div>;
  const explanation = <small>{version === 'personality-v1' ? '١٢ سؤالًا عن أسلوبك وطباعك، في أربعة محاور.' : '١٥ عبارة تصف أسلوبك في خمسة محاور.'} {required ? 'اختر ما يشبهك في كل موقف لنكمل صورة شخصيتك. ' : 'يمكنك إكمالها لاحقًا. '}هي قراءة إرشادية وليست اختبارًا نفسيًا أو توقعًا لنجاح الزواج.</small>;
  return <section className="nf-personality" aria-label="أسئلة الشخصية">
    {!registration && privacy}
    <div className="nf-personality-progress"><span>{remainingOnly ? 'ملامح شخصيتك' : <>ملمح {arabicNumber(index + 1)} <i>/ {arabicNumber(personalityQuestions.length)}</i></>}</span><span aria-live="polite">{count === personalityQuestions.length ? 'اكتملت ملامح شخصيتك' : `${arabicNumber(count)} إجابات تعبّر عنك`}</span></div>
    <div className="nf-personality-meter" role="progressbar" aria-label="اكتمال إجابات الشخصية" aria-valuenow={count} aria-valuemin={0} aria-valuemax={personalityQuestions.length}><span style={{ transform: `scaleX(${count / personalityQuestions.length})` }} /></div>
    {positions.length>0 && <><details className="nf-question-map"><summary>خريطة الأسئلة <span>{remainingOnly ? 'المتبقي فقط' : 'راجع أي إجابة'}<ChevronLeft size={14} aria-hidden="true"/></span></summary><div>{positions.map(itemIndex=>{const item=personalityQuestions[itemIndex];return <button key={item.id} type="button" disabled={required && !answered && itemIndex > index} aria-label={`السؤال ${arabicNumber(itemIndex+1)}: ${item.title}${answers[item.id] ? '، تمت الإجابة' : ''}`} aria-current={index===itemIndex ? 'step' : undefined} data-answered={Boolean(answers[item.id])||undefined} onClick={event=>{setIndex(itemIndex);const panel=event.currentTarget.closest('details');if(panel)panel.open=false;}}><span>{arabicNumber(itemIndex+1)}</span>{answers[item.id]?<Check size={13} aria-hidden="true"/>:<i aria-hidden="true"/>}</button>})}</div></details>
    <fieldset key={question.id} ref={card} className="nf-personality-card"><legend ref={title} tabIndex={-1}><span aria-hidden="true">✦</span>{question.title}</legend><p ref={prompt} tabIndex={registration ? -1 : undefined}>{question.prompt}</p><AnswerScale label={question.prompt} value={answers[question.id]} options={question.options} haptic onChange={answer}/></fieldset>
    <nav className="nf-personality-nav" aria-label="التنقل بين أسئلة الشخصية"><button type="button" data-nf-back={position > 0 ? "local" : undefined} disabled={position <= 0} onClick={() => setIndex(positions[position-1])}><ChevronRight size={17} aria-hidden="true" />السابق</button>{!required && <button type="button" className="nf-personality-later" onClick={() => { if (answers[question.id]) answer(""); else if (position < positions.length-1) setIndex(positions[position+1]); }}>{answers[question.id] ? 'إزالة الاختيار' : 'أجيب لاحقًا'}</button>}{position < positions.length-1 ? <button type="button" className="nf-personality-next" disabled={required && !answered} onClick={() => setIndex(positions[position+1])}>التالي<ChevronLeft size={17} aria-hidden="true" /></button> : firstMissing >= 0 && firstMissing !== index ? <button type="button" className="nf-personality-next" disabled={required && !answered} onClick={()=>setIndex(firstMissing)}>إكمال المتبقي<ChevronLeft size={17} aria-hidden="true"/></button> : <span className="nf-personality-last">{required && !answered ? "اختر إجابتك الأخيرة" : "آخر سؤال"}</span>}</nav></>}
    {count === personalityQuestions.length && <p className="nf-personality-complete" role="status"><Check size={18} aria-hidden="true"/>ملفك أصبح أغنى. يمكنك المتابعة للخطوة التالية.</p>}
    {registration ? <details className="nf-question-about"><summary><LockKeyhole size={15} aria-hidden="true"/><span>إجاباتك خاصة · كيف نستخدمها؟</span><ChevronLeft size={15} aria-hidden="true"/></summary><div>{privacy}{explanation}</div></details> : explanation}
  </section>;
}

/** Hobbies in the member's own words: quick picks plus anything they write, up to eight. */
export function HobbiesField({ value, required = false, onChange }: { value?: string[]; required?: boolean; onChange: (value: string[] | undefined) => void }) {
  const [draft, setDraft] = useState('');
  const chosen = value ?? [];
  const has = (hobby: string) => chosen.some(item => item.toLowerCase() === hobby.toLowerCase());
  const full = chosen.length >= maxHobbies;
  const set = (next: string[]) => onChange(next.length ? next : undefined);
  const toggle = (hobby: string) => has(hobby) ? set(chosen.filter(item => item.toLowerCase() !== hobby.toLowerCase())) : !full && set([...chosen, hobby]);
  const typed = cleanHobby(draft);
  const addable = typed.length >= 2 && !has(typed) && !full && !/https?:\/\/|www\.|@|[0-9٠-٩]{5,}/i.test(typed);
  function add() { if (!addable) return; set([...chosen, typed]); setDraft(''); }
  const own = chosen.filter(item => !hobbySuggestions.includes(item));
  return <fieldset className="nf-hobbies">
    <legend className="mi-sr-only">هواياتي</legend>
    <div className="nf-hobby-add">
      <input aria-label="أضف هواية بكلماتك" placeholder="اكتب هواية بكلماتك" value={draft} maxLength={maxHobbyLength} enterKeyHint="done" disabled={full}
        onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add(); } }}/>
      <button type="button" onClick={add} disabled={!addable}>إضافة</button>
    </div>
    <div className="nf-hobby-chips" role="group" aria-label="هوايات شائعة">
      {[...own, ...hobbySuggestions].map(hobby => <button key={hobby} type="button" aria-pressed={has(hobby)} disabled={!has(hobby) && full} onClick={() => toggle(hobby)}>
        {has(hobby) && <Check size={14} aria-hidden="true"/>}<span dir="auto">{hobby}</span>
      </button>)}
    </div>
    <p className="nf-hobby-count" aria-live="polite">{chosen.length ? `${arabicNumber(chosen.length)} من ${arabicNumber(maxHobbies)}` : required ? 'اختر هواية واحدة على الأقل' : ''}</p>
  </fieldset>;
}
