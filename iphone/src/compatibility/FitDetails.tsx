import { useId, useRef } from "react";
import { CircleHelp, Fingerprint, MessageCircle, SlidersHorizontal } from "../BrandIcons";
import { dimensionsForVersion, preferencePercentage, personalityPercentage, type MatchFit } from "./model";
export { preferencePercentage, personalityPercentage } from "./model";
import { PersonalityAnalysis } from "./PersonalityAnalysis";
import { PreferenceInsights } from "./PreferenceInsights";
import { LogoCompatibilityMark } from "./LogoCompatibilityMark";
import { ProfileFit } from "./ProfileFit";
import "./score-tile.css";
import "./fit.css";

const arabic = new Intl.NumberFormat("ar-SA", { numberingSystem: "arab" });
const topic = (id: string, version?: string) => dimensionsForVersion(version).find(dimension => dimension.id === id);

export function partialPreferenceCoverage(fit?: MatchFit) {
  if (!fit || !Number.isInteger(fit.covered) || !Number.isInteger(fit.total) || fit.covered < 0 || fit.covered >= fit.total) return null;
  return `${arabic.format(fit.covered)} من ${arabic.format(fit.total)}`;
}

export function suggestedQuestions(fit?: MatchFit) {
  const ids = fit && ["marriage-v1", "marriage-v2", "marriage-v3", "marriage-v4"].includes(fit.version) ? [...fit.discussion, ...fit.missing, ...fit.strengths] : [];
  const questions = ids.map(id => topic(id, fit?.version)?.discussion).filter((value): value is string => Boolean(value));
  return [...new Set([...questions, "كيف تتصور توزيع المسؤوليات في بيتنا؟", "عند الاختلاف، ما الذي يساعدك على العودة للحوار؟"])].slice(0, 3);
}

export function FitDetails({ fit, profile = false }: { fit: MatchFit; profile?: boolean }) {
  const heading = useId();
  const personalityId=useId();
  const preferenceId=useId();
  const personalityPanel=useRef<HTMLDetailsElement>(null);
  const preferencePanel=useRef<HTMLDivElement>(null);
  if (!["marriage-v1", "marriage-v2", "marriage-v3", "marriage-v4"].includes(fit.version)) return null;
  const preference = preferencePercentage(fit);
  const coverage = partialPreferenceCoverage(fit);
  // Name what the dash is waiting for. The comparison cannot tell whose answer is missing, so it never says.
  const missingTopics = (Array.isArray(fit.missing) ? fit.missing : []).map(id => topic(id, fit.version)?.title).filter((title): title is string => Boolean(title)).slice(0, 3);
  const hasPersonality = fit.personality?.version === 'personality-v1' || fit.personality?.version === 'personality-v2';
  const personality = personalityPercentage(fit);
  const personalityUnavailable=personality===null&&fit.personality?.complete===true;
  function explainPreferences(){
    const panel=preferencePanel.current;if(!panel)return;
    panel.focus({preventScroll:true});
    const reduced=document.documentElement.dataset.nfMotion==='reduced'||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
  }
  function explainPersonality(){
    const panel=personalityPanel.current;if(!panel)return;
    panel.open=true;
    panel.querySelector('summary')?.focus({preventScroll:true});
    const reduced=document.documentElement.dataset.nfMotion==='reduced'||window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    panel.scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});
  }
  return <section className="nf-fit" aria-labelledby={heading}>
    <header className="nf-fit-heading">
      <h2 id={heading} className="nf-fit-title">التوافق بينكما</h2>
    </header>
    <div className="nf-fit-scores">
      <div className="nf-fit-score" data-fit-score="preferences">
        <SlidersHorizontal className="nf-score-icon" size={20} strokeWidth={1.5} aria-hidden="true"/>
        <h3>درجة توافق التفضيلات</h3>
        {profile && preference !== null
          ? <span className="nf-fit-score-mark" role="img" aria-label={`${arabic.format(preference)} بالمئة`}><LogoCompatibilityMark percentage={preference} prominent/><bdi aria-hidden="true">{arabic.format(preference)}٪</bdi></span>
          : profile ? <span className="nf-fit-score-mark" data-pending="" role="img" aria-label="بانتظار التقييمين"><LogoCompatibilityMark percentage={0} prominent/></span>
          : <strong role="img" aria-label={preference === null ? 'بانتظار التقييمين' : `${arabic.format(preference)} بالمئة`}>{preference === null ? <span className="nf-score-pending" aria-hidden="true">—</span> : <bdi dir="ltr">{preference}%</bdi>}</strong>}
        <div className="nf-score-track" aria-hidden="true"><span style={{width:`${preference ?? 0}%`}}/></div>
        <p>{preference !== null ? 'بحسب ما يهمّ كل طرف في شريك الحياة' : coverage
          ? `يمكن مقارنة ${coverage} من مواضيع التفضيلات بينكما. تظهر النسبة عند اكتمال بيانات المقارنة.`
          : 'تظهر النسبة عند اكتمال بيانات المقارنة بينكما.'}{preference === null && missingTopics.length > 0 && <span className="nf-fit-missing"> بقيت مواضيع لم تكتمل إجاباتها عند أحدكما: {missingTopics.join('، ')}{fit.missing.length > missingTopics.length ? ' وغيرها' : ''}.</span>}</p>
        {!profile && <button type="button" className="nf-personality-explain" aria-controls={preferenceId} onClick={explainPreferences}>{preference===null?'قراءة الإجابات المتاحة':'كيف حُسبت الدرجة؟'}<CircleHelp size={15}/></button>}
      </div>
      {!profile && fit.version === 'marriage-v4' && typeof fit.partnerPersonalityFit === 'number' && Number.isInteger(fit.partnerPersonalityFit) && fit.partnerPersonalityFit >= 0 && fit.partnerPersonalityFit <= 100 &&
        <div className="nf-fit-score" data-fit-score="partner-personality">
          <Fingerprint className="nf-score-icon" size={20} aria-hidden="true"/><h3>توافق تفضيلات الشخصية</h3>
          <strong>{arabic.format(fit.partnerPersonalityFit)}<small> من ١٠٠</small></strong>
          <p>مدى توافق صفاتكما مع ما يبحث عنه كل طرف في شريكه.</p>
        </div>}
      {hasPersonality && <div className="nf-fit-score personality" data-fit-score="personality">
        <Fingerprint className="nf-score-icon" size={20} strokeWidth={1.5} aria-hidden="true"/>
        <h3>تشابه الإجابات الشخصية</h3>
        {profile && personality !== null
          ? <span className="nf-fit-score-mark" role="img" aria-label={`${arabic.format(personality)} بالمئة`}><LogoCompatibilityMark percentage={personality} personality prominent/><bdi aria-hidden="true">{arabic.format(personality)}٪</bdi></span>
          : <strong role="img" aria-label={personality === null ? personalityUnavailable?'تعذّر التحقق من النتيجة':'بانتظار التقييمين' : `${arabic.format(personality)} بالمئة`}>{personality === null ? <span className="nf-score-pending" aria-hidden="true">—</span> : <bdi dir="ltr">{personality}%</bdi>}</strong>}
        <div className="nf-score-track" aria-hidden="true"><span style={{width:`${personality ?? 0}%`}}/></div>
        <p>{personality === null ? personalityUnavailable?'تعذّر التحقق من النتيجة':'بانتظار اكتمال التقييمين' : 'تشابه أسلوبكما وطباعكما'}</p>
        {!profile && <button type="button" className="nf-personality-explain" aria-controls={personalityId} onClick={explainPersonality}>{personality===null?'عن هذا التقييم':'لماذا هذه النسبة؟'}<CircleHelp size={15}/></button>}
      </div>}
    </div>
    {profile ? <ProfileFit fit={fit} hasPersonality={hasPersonality} questions={suggestedQuestions(fit)}/> : <>
      <div id={preferenceId} ref={preferencePanel} tabIndex={-1} className="nf-preference-panel" aria-label="أسباب توافق التفضيلات"><PreferenceInsights fit={fit}/></div>
      {hasPersonality && <PersonalityAnalysis fit={fit} id={personalityId} panelRef={personalityPanel}/>}
      <section className="nf-fit-conversation"><h3><MessageCircle size={17} aria-hidden="true"/><span>سؤال لبداية أوضح</span></h3><div><p>{suggestedQuestions(fit)[0]}</p></div></section>
    </>}
    <p className="nf-fit-boundary">تصف النسب توافق إجاباتكما. لا تتنبأ بنجاح الزواج.</p>
  </section>;
}
