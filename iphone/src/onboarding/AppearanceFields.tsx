import { CriteriaQuestion as Criterion, targetMode } from './CriteriaQuestion';
import { Check } from "../BrandIcons";
import { skinTones, dressStyles, dressFlexibilities, type SkinTone, type DressStyle } from "../compatibility/appearance";
import { type MarriageBasics, type PartnerCriteria } from "../compatibility/marriage";
import "./appearance-fields.css";

const currentTones = skinTones.filter(tone => tone.value !== "tone_3" && tone.value !== "tone_7");
const retiredTones = skinTones.filter(tone => tone.value === "tone_3" || tone.value === "tone_7");

export function ToneChoices({ selected, change, multiple = false }: { selected: readonly SkinTone[]; change: (tone: SkinTone) => void; multiple?: boolean }) {
  return <><div className="nf-tone-choices" role="group" aria-label={multiple ? "درجات البشرة المقبولة" : "درجة البشرة"}>
    {currentTones.map(tone => <button type="button" key={tone.value} aria-label={tone.label} aria-pressed={selected.includes(tone.value)} onClick={() => change(tone.value)}>
      <span className="nf-tone-sample" style={{ backgroundColor: tone.color }} aria-hidden="true">{selected.includes(tone.value) && <Check size={15} />}</span><small>{tone.label}</small>
    </button>)}
  </div>
    {retiredTones.filter(tone => selected.includes(tone.value)).map(tone =>
      multiple
        ? <button type="button" className="nf-appearance-clear" key={tone.value} onClick={() => change(tone.value)}>إزالة الاختيار السابق · {tone.label}</button>
        : <small key={tone.value}>الدرجة المحفوظة · {tone.label}</small>
    )}
  </>;
}

export function SelfAppearanceFields({ value, gender, onChange, sensitiveAllowed = true, skinRequired = false, dressRequired = false, showDress = true }: { showDress?: boolean; skinRequired?: boolean; dressRequired?: boolean; value: MarriageBasics; gender?: string; onChange: (patch: Partial<MarriageBasics>) => void; sensitiveAllowed?: boolean }) {
  return <>
    {sensitiveAllowed && <fieldset className="nf-appearance-self"><legend>درجة البشرة{!skinRequired && " — اختياري"}</legend><small>اختر الدرجة الأقرب للون بشرتك. قد تختلف الألوان قليلًا بحسب الشاشة.</small>
      <ToneChoices selected={value.skinTone ? [value.skinTone] : []} change={skinTone => onChange({ skinTone: !skinRequired && value.skinTone === skinTone ? undefined : skinTone })} />
      {!skinRequired && <button type="button" className="nf-appearance-clear" onClick={() => onChange({ skinTone: undefined })}>أفضل عدم الإفصاح</button>}
    </fieldset>}
    {gender === "woman" && showDress && <>
      <label>لباسي الحالي<select value={value.dressStyle ?? ""} onChange={e => onChange({ dressStyle: e.target.value as DressStyle || undefined })}><option value="" disabled={dressRequired}>{dressRequired ? 'اختاري لباسك الحالي' : 'أفضل عدم الإفصاح'}</option>{dressStyles.map(style => <option key={style.value} value={style.value}>{style.label}</option>)}</select></label>
      <label>موقفك من تغيير اللباس<select value={value.dressFlexibility ?? ""} onChange={e => onChange({ dressFlexibility: e.target.value as MarriageBasics["dressFlexibility"] || undefined })}><option value="" disabled={dressRequired}>{dressRequired ? 'اختاري ما يناسبك' : 'أفضل إضافتها لاحقًا'}</option>{dressFlexibilities.filter(option => !dressRequired || option.value !== 'prefer_not_to_say').map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <small>الانفتاح على النقاش لا يعني الموافقة على التغيير. اختيارك يعود إليكِ.</small>
    </>}
  </>;
}

export function AppearanceCriteriaFields({ show = () => true, value, gender, onChange, sensitiveAllowed = true }: { show?:(key:keyof PartnerCriteria)=>boolean; value: PartnerCriteria; gender?: string; onChange: (patch: Partial<PartnerCriteria>) => void; sensitiveAllowed?: boolean }) {
  const selectedTones = value.skinTone?.values ?? [];
  const selectedStyles = value.dressStyle?.values ?? [];
  return <>
    {sensitiveAllowed && show("skinTone") && <Criterion reveals="الدرجات" criterion="skinTone" title="لون البشرة" value={value.skinTone?.mode} onChange={mode => onChange({ skinTone: mode === "any" ? { mode } : { ...value.skinTone, mode } })}>
      <p>اختر كل الدرجات التي تناسب تفضيلك.</p><ToneChoices multiple selected={selectedTones} change={tone => onChange({ skinTone: { mode: targetMode(value.skinTone?.mode), values: selectedTones.includes(tone) ? selectedTones.filter(v => v !== tone) : [...selectedTones, tone] } })} />
    </Criterion>}
    {gender === "man" && <>
      {show("dressStyle") && <Criterion reveals="اللباس" criterion="dressStyle" title="لباس الشريكة الحالي" value={value.dressStyle?.mode} onChange={mode => onChange({ dressStyle: mode === "any" ? { mode } : { ...value.dressStyle, mode } })}>
        <p>اختر الخيارات التي تناسبك كما هي الآن.</p><div className="nf-criterion-checks">{dressStyles.map(style => <label key={style.value}><input type="checkbox" checked={selectedStyles.includes(style.value)} onChange={e => onChange({ dressStyle: { mode: targetMode(value.dressStyle?.mode), values: e.target.checked ? [...selectedStyles, style.value] : selectedStyles.filter(v => v !== style.value) } })} />{style.label}</label>)}</div>
      </Criterion>}
      {show("dressFlexibility") && <Criterion reveals="التفضيل" criterion="dressFlexibility" title="الانفتاح على تغيير اللباس" value={value.dressFlexibility?.mode} onChange={mode => onChange({ dressFlexibility: mode === "any" ? { mode } : { ...value.dressFlexibility, mode } })}>
        <label>ما الذي يناسبك؟<select value={value.dressFlexibility?.target ?? ""} onChange={e => onChange({ dressFlexibility: { mode: targetMode(value.dressFlexibility?.mode), target: e.target.value as "open_to_discussion" | "open_to_change" } })}><option value="" disabled>اختر ما يناسبك</option><option value="open_to_discussion">منفتحة على النقاش</option><option value="open_to_change">منفتحة على التغيير إذا اقتنعت به</option></select></label>
        <small>الانفتاح على النقاش وحده لا يعني الاستعداد للتغيير. هذه الاختيارات لا تُلغي تفضيلك للباس الحالي.</small>
      </Criterion>}
    </>}
  </>;
}
