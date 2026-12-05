import { useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw, ShieldCheck } from 'lucide-react';
import { AdminError, friendly } from './client';
import type { AdminApi } from './types';
import { holdReasonLabels, ratingLabels, redFlagLabels, rubricLabels, screeningView, type RegistrationScreening } from './screening';

const marks = { hold: ['rose', 'مهم'], flag: ['gold', 'ملاحظة'], note: ['neutral', 'للعلم'], good: ['green', 'جيد'] } as const;
const day = (value: string) => new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium' }).format(new Date(value));
const when = (value: string) => new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));

/** Private screening signals for one applicant. A triage aid: the decision stays with the reviewer. */
export function RegistrationScreeningPanel({ id, api, open = false }: { id: string; api: AdminApi; open?: boolean }) {
  const [value, setValue] = useState<RegistrationScreening | null>(), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const loading = useRef(false);
  async function load() {
    if (loading.current || !api.registrationScreening) return;
    loading.current = true; setBusy(true); setError(''); setValue(undefined);
    try { const next = await api.registrationScreening(id); if (mounted.current) setValue(next); }
    // PGRST202: the database does not have the screening migration yet.
    catch (problem) { if (mounted.current) setError(problem instanceof AdminError && problem.code === 'PGRST202' ? 'فحص الطلبات غير مفعّل في قاعدة البيانات بعد.' : friendly(problem)); }
    finally { loading.current = false; if (mounted.current) setBusy(false); }
  }
  // A held application opens with its screening loaded: the reason is the first thing to read.
  useEffect(() => { if (open) void load(); }, [open, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const view = value ? screeningView(value) : null;
  return <details className="review-section screening" open={open || undefined} onToggle={event => { if (event.currentTarget.open && value === undefined && !busy && !error) void load(); }}>
    <summary><ShieldCheck size={17} aria-hidden="true" /> فحص الطلب <ChevronDown size={16} aria-hidden="true" /></summary>
    <p className="muted">مؤشرات مساعدة للمراجع، وليست قرارًا. لا يُقبل أو يُرفض أحد بناءً عليها وحدها. لا يرى العضو تفاصيلها؛ إذا عُلّق طلبه يُخبَر فقط أن حسابه بانتظار موافقة الإدارة.</p>
    {busy && <p role="status">جارٍ تحميل الفحص…</p>}
    {error && <p role="alert">{error}</p>}
    {value === null && <p className="quiet-box">لا يوجد طلب مكتمل لهذا الحساب بعد.</p>}
    {value && view && <>
      <p className="screening-route"><span className={'badge ' + (view.route === 'hold' ? 'rose' : view.route === 'review' ? 'gold' : 'green')}>{view.routeLabel}</span>
        {value.computedAt && <small className="muted">آخر فحص · {when(value.computedAt)}</small>}</p>
      {!!value.holdReasons?.length && <p className="screening-hold">عُلّق الطلب للمراجعة اليدوية، وأُخبر العضو بذلك: {value.holdReasons.map(reason => holdReasonLabels[reason] ?? reason).join('، ')}.</p>}
      {view.stages.map(stage => <section key={stage.id} className="screening-stage">
        <h4>{stage.title}</h4>
        {stage.findings.length ? <ul>{stage.findings.map((finding, index) => <li key={index} data-level={finding.level}>
          <span className={'badge ' + marks[finding.level][0]}>{marks[finding.level][1]}</span><span>{finding.text}</span></li>)}</ul>
          : <p className="muted">لا ملاحظات.</p>}
      </section>)}
      <section className="screening-stage">
        <h4>حوار لونا</h4>
        {!value.agreedAt ? <p className="muted">طلب أقدم من إقرار حفظ بيانات الطلب، فلا يُحلَّل حواره ولا تُعرض عدّادات جهازه.</p>
          : !value.rubric ? <p className="muted">لم يُحلَّل الحوار بعد.</p>
          : <>
            <dl className="member-facts">{(Object.keys(rubricLabels) as Array<keyof typeof rubricLabels>).map(key => <div key={key}>
              <dt>{rubricLabels[key]} · {ratingLabels[value.rubric![key].rating]}</dt>
              <dd dir="auto">{value.rubric![key].quotes.length ? value.rubric![key].quotes.map((quote, index) => <q key={index}>{quote}</q>) : <span className="muted">لا اقتباس.</span>}</dd>
            </div>)}</dl>
            {!!value.rubric.redFlags.length && <ul>{value.rubric.redFlags.map((flag, index) => <li key={index} data-level="hold">
              <span className="badge rose">مهم</span><span>{redFlagLabels[flag.kind] ?? redFlagLabels.other}: <q dir="auto">{flag.quote}</q></span></li>)}</ul>}
            {value.rubricAt && <small className="muted">تحليل آلي يستشهد بكلمات العضو نفسها، والقرار للمراجع · {day(value.rubricAt)}</small>}
          </>}
      </section>
      {value.agreedAt && <small className="muted">وافق على حفظ بيانات طلبه للمراجعة · {day(value.agreedAt)}</small>}
    </>}
    {!busy && (value !== undefined || error) && <button className="secondary" type="button" onClick={() => void load()}><RefreshCw size={15} aria-hidden="true" /> تحديث الفحص</button>}
  </details>;
}
