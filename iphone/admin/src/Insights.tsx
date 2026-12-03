import { useEffect, useMemo, useState } from 'react';
import { Clock, Cpu, DoorOpen, Megaphone } from 'lucide-react';
import type { AdminApi, Insights as Data } from './types';
import { number, since } from './time';

export const leaveLabels: Record<string, string> = {
  married: 'تزوّجت أو تمّت خطبتي', found_outside: 'وجدت شخصًا خارج وُدَين', no_matches: 'لم أجد ملفات مناسبة', price: 'السعر',
  privacy: 'قلق على الخصوصية', hard_to_use: 'صعوبة الاستخدام', need_time: 'أحتاج وقتًا', talking_to_someone: 'أتعرّف على شخص حاليًا', busy: 'سفر أو انشغال', other: 'سبب آخر',
};
const sourceLabels: Record<string, string> = {
  friend_family: 'صديق أو قريب', instagram: 'إنستغرام', tiktok: 'تيك توك', snapchat: 'سناب شات', x: 'إكس', youtube: 'يوتيوب',
  search: 'بحث في الإنترنت', event: 'فعالية', other: 'أخرى', referral: 'رابط دعوة', unknown: 'لم يُذكر',
};
const aiLabels: Record<string, string> = {
  luna_interview: 'جلسة لونا', opener: 'بدايات الحديث', luna_search: 'البحث مع لونا', deep_analysis: 'التحليل المعمّق', safety_screen: 'فرز رسائل البلاغات', deep_demo: 'تجربة التحليل المعمّق',
};
const dayLabel = (day: string) => new Intl.DateTimeFormat('ar-SA-u-ca-gregory', { weekday: 'short' }).format(new Date(day + 'T12:00:00'));

function Bars({ rows, label }: { rows: { key: string; count: number; note?: string }[]; label: (key: string) => string }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  return <ul className="bar-list">{rows.map(row => <li key={row.key + (row.note ?? '')}>
    <span className="bar-label">{label(row.key)}{row.note && <small>{row.note}</small>}</span>
    <span className="bar-track" aria-hidden="true"><span style={{ inlineSize: `${Math.max(4, row.count / max * 100)}%` }} /></span>
    <b>{number(row.count)}</b></li>)}</ul>;
}

export function Insights({ api, onError }: { api: AdminApi; onError: (problem: unknown) => void }) {
  const [data, setData] = useState<Data | null>(null), [error, setError] = useState(''), [threshold, setThreshold] = useState(''), [saving, setSaving] = useState(false), [saved, setSaved] = useState('');
  const [leaveKind, setLeaveKind] = useState<'delete' | 'pause'>('delete');
  useEffect(() => {
    let live = true;
    void api.insights!(30).then(value => { if (live) { setData(value); setThreshold(String(value.aiThreshold)); } }, problem => { if (live) { setError(problem instanceof Error ? problem.message : 'تعذّر التحميل.'); onError(problem); } });
    return () => { live = false; };
  }, [api, onError]);
  const ai = useMemo(() => {
    if (!data) return null;
    const days = [...new Set(data.aiDays.map(r => r.day))].sort();
    const totals = days.map(day => ({ day, calls: data.aiDays.filter(r => r.day === day).reduce((s, r) => s + r.calls, 0) }));
    const today = days.at(-1);
    const features = data.aiDays.filter(r => r.day === today).sort((a, b) => b.calls - a.calls);
    return { totals, today: totals.at(-1)?.calls ?? 0, features, max: Math.max(...totals.map(t => t.calls), 1) };
  }, [data]);
  async function saveThreshold() {
    const value = Number(threshold); if (!Number.isInteger(value) || saving) return;
    setSaving(true); setSaved('');
    try { const result = await api.aiThreshold!(value); setData(old => old && { ...old, aiThreshold: result.aiThreshold }); setSaved('حُفظ الحد. يصلك تنبيه مرة واحدة في اليوم عند تجاوزه.'); }
    catch (problem) { setSaved(problem instanceof Error ? problem.message : 'تعذّر الحفظ.'); onError(problem); }
    finally { setSaving(false); }
  }
  if (error) return <p className="notice error" role="alert">{error}</p>;
  if (!data || !ai) return <div className="list-loading" role="status" aria-label="جارٍ التحميل"><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div>;
  const w = data.waiting;
  const leave = data.leave.filter(r => r.kind === leaveKind);
  return <div className="insights">
    <section aria-labelledby="ins-wait">
      <h2 className="section-title" id="ins-wait"><Clock size={17} aria-hidden="true" /> أوقات الاستجابة</h2>
      <div className="stats-grid">
        <div className="stat"><span className="stat-icon" aria-hidden="true"><Clock /></span><strong>{number(w.reportsOpen)}</strong><span>بلاغات مفتوحة · أقدمها {since(w.oldestReport)}</span></div>
        <div className={'stat' + (w.reportsOverdue ? ' is-late' : '')}><span className="stat-icon" aria-hidden="true"><Clock /></span><strong>{number(w.reportsOverdue)}</strong><span>بلاغات تجاوزت المدة</span></div>
        <div className="stat"><span className="stat-icon" aria-hidden="true"><Clock /></span><strong>{number(w.supportOpen)}</strong><span>طلبات مساعدة مفتوحة · أقدمها {since(w.oldestSupport)}</span></div>
        <div className={'stat' + (w.supportOverdue ? ' is-late' : '')}><span className="stat-icon" aria-hidden="true"><Clock /></span><strong>{number(w.supportOverdue)}</strong><span>طلبات لم يُرد عليها خلال ٢٤ ساعة</span></div>
      </div>
      <p className="fine-print plain">المدة المستهدفة: ٤ ساعات للبلاغات العاجلة، و٢٤ ساعة لغيرها ولطلبات المساعدة.</p>
    </section>
    <div className="insights-grid">
      <section className="panel" aria-labelledby="ins-ai">
        <div className="panel-heading"><span className="panel-icon" aria-hidden="true"><Cpu /></span><div><h2 id="ins-ai">استخدام الذكاء الاصطناعي</h2><p>طلبات اليوم {number(ai.today)} من حد التنبيه {number(data.aiThreshold)}</p></div></div>
        <div className="meter" role="img" aria-label={`استُخدم ${Math.round(ai.today / data.aiThreshold * 100)}٪ من حد التنبيه اليومي`}><span style={{ inlineSize: `${Math.min(100, ai.today / data.aiThreshold * 100)}%` }} data-over={ai.today > data.aiThreshold || undefined} /></div>
        <div className="day-bars" role="img" aria-label="طلبات الذكاء الاصطناعي في آخر ٧ أيام">{ai.totals.map(t => <div key={t.day}><b>{number(t.calls)}</b><span style={{ blockSize: `${Math.max(4, t.calls / ai.max * 100)}%` }} data-over={t.calls > data.aiThreshold || undefined} /><small>{dayLabel(t.day)}</small></div>)}</div>
        <h3 className="mini-title">اليوم حسب الميزة</h3>
        <Bars rows={ai.features.map(f => ({ key: f.feature, count: f.calls }))} label={key => aiLabels[key] ?? key} />
        <form className="inline-form" onSubmit={event => { event.preventDefault(); void saveThreshold(); }}>
          <label>حد التنبيه اليومي<input type="number" inputMode="numeric" min={50} max={1000000} step={50} value={threshold} onChange={event => setThreshold(event.target.value)} /></label>
          <button className="secondary" disabled={saving || Number(threshold) === data.aiThreshold}>حفظ</button>
        </form>
        {saved && <p className="notice" role="status">{saved}</p>}
        <p className="fine-print">عدد الطلبات وليس التكلفة. البحث مع لونا وتجربة التحليل تُحسب لليوم الحالي فقط.</p>
      </section>
      <div>
        <section className="panel" aria-labelledby="ins-leave">
          <div className="panel-heading"><span className="panel-icon" aria-hidden="true"><DoorOpen /></span><div><h2 id="ins-leave">أسباب المغادرة</h2><p>آخر {number(data.span)} يومًا · اختيارية ودون ربط بالحساب</p></div></div>
          <div className="filters compact" role="group" aria-label="نوع المغادرة">{(['delete', 'pause'] as const).map(kind => <button key={kind} aria-pressed={leaveKind === kind} onClick={() => setLeaveKind(kind)}>{kind === 'delete' ? 'حذف الحساب' : 'إيقاف مؤقت'}</button>)}</div>
          {leave.length ? <Bars rows={leave.map(r => ({ key: r.reason, count: r.count }))} label={key => leaveLabels[key] ?? key} /> : <p className="muted pad">لا توجد أسباب مسجّلة بعد.</p>}
        </section>
        <section className="panel" aria-labelledby="ins-src">
          <div className="panel-heading"><span className="panel-icon" aria-hidden="true"><Megaphone /></span><div><h2 id="ins-src">مصادر الأعضاء الجدد</h2><p>آخر {number(data.span)} يومًا · من إجابة العضو أو رابط الحملة</p></div></div>
          <Bars rows={data.sources.map(r => ({ key: r.source, count: r.count }))} label={key => sourceLabels[key] ?? key} />
          {!!data.campaigns.length && <><h3 className="mini-title">الحملات</h3><table className="mini-table"><thead><tr><th>الحملة</th><th>المصدر</th><th>أعضاء</th></tr></thead><tbody>{data.campaigns.map(c => <tr key={c.campaign + c.source}><td><bdi>{c.campaign}</bdi></td><td>{sourceLabels[c.source ?? ''] ?? c.source ?? '—'}</td><td>{number(c.count)}</td></tr>)}</tbody></table></>}
          <p className="fine-print">لتتبّع حملة أضف إلى الرابط <bdi dir="ltr">?utm_source=tiktok&amp;utm_campaign=launch</bdi>، أو رمز دعوة <bdi dir="ltr">?ref=NAME</bdi>.</p>
        </section>
      </div>
    </div>
  </div>;
}
