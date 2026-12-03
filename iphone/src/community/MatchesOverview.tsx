import memberAr from '../member-copy.ts';
import {useMembershipAccess,MembershipPrompt} from '../membership/access';
import { useEffect, useId, useMemo, useState } from 'react';
import { ArrowLeft, Check, LockKeyhole, MessageCircle, Ring, Search } from '../BrandIcons';
import { BarTitle, Brand } from '../Brand';
import { PersonAvatar } from '../avatars/PersonAvatar';
import { FamilyManagedIdentity } from '../family/FamilyManagedIdentity';
import { MotionPressButton, MotionReveal } from '../motion/Reanimated';
import { preferencePercentage } from '../compatibility/model';
import '../compatibility/score-tile.css';
import { ChapterArt } from '../onboarding/ChapterArt';
import { CommunitySkeleton } from './CommunitySkeleton';
import { RequestHistory } from './RequestHistory';
import type { CommunitySource, Connection, StepProgress } from './data';
import { readAlertProgress } from '../notifications/alertProgress';
import { journeyStages } from '../notifications/ActivityAlerts';
import './matches-overview.css';

type Props = {
  source: CommunitySource; connections: Connection[]; loading: boolean; error: string;
  onRetry: () => void; onBrowse: () => void; onProfile: (id: string) => void;
  onConversation: (id: string, origin: Element | null) => void;
  busy: boolean; onAccept: (id: string) => void; onDecline: (id: string) => void; onRemove: (id: string) => void;
};
const number = new Intl.NumberFormat('ar-SA');
const dates = new Intl.DateTimeFormat('ar-SA', { day: 'numeric', month: 'short', calendar: 'gregory', timeZone: 'Asia/Riyadh' });
const stamp = (row: Connection) => Date.parse(row.updatedAt || row.createdAt || '') || 0;
/** Short names for the three agreed stages, in the order the journey sheet uses. */
const stageShort = ['التعارف', 'أساسيات الزواج', 'الأهل'] as const;

/** Where the two of you are, read from the agreed stage; never estimated. */
function JourneyTrack({ progress }: { progress: StepProgress }) {
  const stage = Math.max(0, Math.min(stageShort.length - 1, progress.stage));
  return <ol className="mo-journey" aria-label={`مرحلة التعارف: ${journeyStages[stage] ?? stageShort[stage]}${progress.exclusive ? '، تعارف حصري' : ''}`}>
    {stageShort.map((label, index) => <li key={label} data-state={index < stage ? 'done' : index === stage ? 'current' : undefined} aria-current={index === stage ? 'step' : undefined}>
      <span className="mo-journey-dot" aria-hidden="true">{index < stage && <Check size={10} strokeWidth={3}/>}</span>
      <span className="mo-journey-label">{label}</span>
    </li>)}
  </ol>;
}

export function MatchesOverview({ source, connections, loading, error, onRetry, onBrowse, onProfile, onConversation, busy, onAccept, onDecline, onRemove }: Props) {
  const {premium,connectionLimit,upgrade}=useMembershipAccess();
  const capacity=connectionLimit??(premium?2:1);
  const logoMaskId = useId();
  const [filter, setFilter] = useState<'all' | 'incoming' | 'outgoing'>('all');
  const [query, setQuery] = useState('');
  const {current, pending, incoming} = useMemo(() => {
    const current = connections.filter(row => row.status === 'accepted').sort((a,b) => stamp(b)-stamp(a));
    const pending = connections.filter(row => row.status === 'pending')
      .sort((a,b) => Number(b.direction === 'incoming')-Number(a.direction === 'incoming') || stamp(b)-stamp(a));
    return {current, pending, incoming:pending.filter(row => row.direction === 'incoming').length};
  }, [connections]);
  const currentKey = current.map(row => row.id).join(',');
  const [progress, setProgress] = useState<Map<string, StepProgress>>(() => new Map());
  useEffect(() => {
    if (!currentKey) return;
    let live = true;
    readAlertProgress(source, current).then(next => { if (live) setProgress(next); }, () => {});
    return () => { live = false; };
    // One batched read per set of active introductions.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source, currentKey]);
  const search = query.trim().normalize('NFKC');
  const requests = pending.filter(row => (filter === 'all' || row.direction === filter) && (!search || row.person.alias.normalize('NFKC').includes(search)));
  const filters = [{id:'all',label:'الكل'}, {id:'incoming',label:'بانتظارك'}, {id:'outgoing',label:'المرسلة'}] as const;
  return <section className="screen-content cm-view mo-view">
    <header className="cm-header"><Brand />
      <BarTitle title="التوافقات" chip={loading && !connections.length ? null : current.length
        ? `${number.format(current.length)} من ${number.format(capacity)} نشطة` : incoming ? `${number.format(incoming)} بانتظارك` : null}/>
    </header>
    {error && <div className="mo-empty" role="alert"><p>{error}</p><MotionPressButton className="btn-secondary" onClick={onRetry}>إعادة المحاولة</MotionPressButton></div>}
    {loading && !connections.length && !error ? <CommunitySkeleton variant="conversations" label="جارٍ تحضير مساحة التعارف…"/> : <>
      <section aria-labelledby="mo-current-title">
        <div className="mo-section-heading mi-sr-only"><h2 id="mo-current-title">الارتباطات الحالية</h2></div>
        {current.length ? <div className="mo-current-grid">{current.map((row,index) => {
          const score = premium&&!row.person.compatibilityLocked?preferencePercentage(row.person.fit):null;
          const unread = row.unreadCount ? number.format(row.unreadCount) : null;
          const profileLabel = row.person.familyManager ? `عرض ملف ${row.person.alias}، بإدارة ${row.person.familyManager}` : `عرض ملف ${row.person.alias}`;
          return <MotionReveal as="article" key={row.id} className="mo-current-card" data-request-row={row.id} delay={Math.min(index*55,110)} distance={8}>
            <button className="mo-current-member" onClick={()=>onProfile(row.id)} aria-label={profileLabel}>
              <span className="mo-portrait-link"><PersonAvatar person={row.person} source={source} className="mo-portrait"/></span>
              <span className="mo-current-copy">
                <span className="mo-person-heading"><strong className="mo-name">{row.person.alias}</strong><FamilyManagedIdentity manager={row.person.familyManager}/></span>
                <span className="mo-person-detail">{[row.person.age > 0 ? number.format(row.person.age) : '',row.person.city].filter(Boolean).join(' · ')}</span>
                {row.person.exclusive && <span className="mo-exclusive"><Ring size={13} aria-hidden="true"/>ارتباط حصري</span>}
              </span>
            </button>
            <div className="mo-current-actions">
            {score !== null && <span className="mo-compatibility-copy" role="img" aria-label={`توافق التفضيلات ${number.format(score)} من ١٠٠`}>
              <span className="mo-logo-progress" aria-hidden="true">
                <img className="mo-logo-track" src="/brand/wudayn-emblem-v2.png" alt="" width="48" height="48"/>
                <svg className="mo-logo-liquid" width="48" height="48" viewBox="0 0 48 48" focusable="false">
                  <defs><mask id={`${logoMaskId}-${index}`} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48">
                    <g transform={`translate(0 ${48*(1-Math.max(0,Math.min(100,score))/100)})`}>
                      <path className="mo-logo-wave mo-logo-wave-back" d="M-48 0Q-36 -5 -24 0T0 0T24 0T48 0T72 0T96 0V100H-48Z" fill="white" opacity=".4"/>
                      <path className="mo-logo-wave" d="M-48 0Q-36 -8 -24 0T0 0T24 0T48 0T72 0T96 0V100H-48Z" fill="white"/>
                    </g>
                  </mask><mask id={`${logoMaskId}-shape-${index}`} maskUnits="userSpaceOnUse" x="0" y="0" width="48" height="48"><image href="/brand/wudayn-emblem-v2.png" width="48" height="48" style={{filter:'brightness(0) invert(1)'}}/></mask></defs>
                  <image href="/brand/wudayn-emblem-v2.png" width="48" height="48" opacity={score>0?1:0} mask={score>=100?undefined:`url(#${logoMaskId}-${index})`}/>
                  {score>0&&score<100&&<g mask={`url(#${logoMaskId}-shape-${index})`}>
                    <g transform={`translate(0 ${48*(1-score/100)})`}>
                      <path className="mo-logo-wave" d="M-48 0Q-36 -8 -24 0T0 0T24 0T48 0T72 0T96 0" fill="none" stroke="#fff7ef" strokeWidth=".9" strokeOpacity=".7"/>
                    </g>
                  </g>}
                </svg>
              </span>
              <span className="nf-score-tile mo-compatibility-caption"><span className="nf-score-tile-copy"><span>توافق التفضيلات</span><strong><bdi>{number.format(score)} من ١٠٠</bdi></strong></span></span>
            </span>}
            {!premium&&<button type="button" className="mo-action" onClick={()=>upgrade('premium')} aria-label="عرض العضوية لفتح نسبة التوافق"><LockKeyhole size={16} aria-hidden="true"/>فتح النسبة</button>}
            </div>
            {progress.get(row.id) && <JourneyTrack progress={progress.get(row.id)!}/>}
            <div className="mo-connection-footer">
            <MotionPressButton
              className="mo-action mo-action-current"
              aria-label={`فتح المحادثة مع ${row.person.alias}${unread ? `، ${unread} غير مقروءة` : ''}`}
              onClick={event=>onConversation(row.id,event.currentTarget.closest('.mo-current-card')?.querySelector('.mo-portrait-link')??null)}
            >
              <MessageCircle size={17} aria-hidden="true"/>
              <span>{row.lastMessage ? 'متابعة المحادثة' : 'فتح المحادثة'}</span>
              {unread && <span className="mo-unread" aria-hidden="true">{unread}</span>}
            </MotionPressButton>
            <button className="mo-remove-match" disabled={busy} onClick={()=>onRemove(row.id)} aria-label={`إنهاء التعارف مع ${row.person.alias}`}>إنهاء التعارف</button>
            </div>
          </MotionReveal>;
        })}
          {current.length < capacity && !loading && !error && <article className="mo-empty-slot" aria-label="مساحة لارتباط جديد" data-open={!current[0].person.exclusive || undefined}>
            {current[0].person.exclusive ? <span className="mo-slot-symbol" aria-hidden="true"><Ring size={24} strokeWidth={1.3}/></span> : <ChapterArt name="introduction" compact/>}
            <div><strong>مساحة لارتباط جديد</strong>
              <p>{current[0].person.exclusive ? 'غير متاحة أثناء الارتباط الحصري.' : `تتيح عضويتك ${number.format(capacity)} ارتباطات متزامنة.`}</p>
            </div>
          </article>}
        </div> : !error && <div className="mo-empty"><span className="mo-empty-mark" aria-hidden="true"><Ring size={30} strokeWidth={1.3}/></span><p>مساحتك لبداية جادّة مع الشخص المناسب.</p><MotionPressButton className="btn-secondary" onClick={onBrowse}>استكشف الملفات<ArrowLeft size={16}/></MotionPressButton></div>}
      </section>
      <section className="mo-requests" aria-labelledby="mo-requests-title">
        <div className="mo-section-heading"><h2 id="mo-requests-title">{incoming ? 'طلبات بانتظارك' : 'طلبات التعارف'}</h2></div>
        {pending.length > 0 && <div className="mo-filters" role="group" aria-label="تصفية الطلبات">{filters.map(item=><MotionPressButton key={item.id} aria-pressed={filter===item.id} onClick={()=>setFilter(item.id)}>{item.label}<span>{number.format(item.id==='all'?pending.length:item.id==='incoming'?incoming:pending.length-incoming)}</span></MotionPressButton>)}</div>}
        {(pending.length>4 || query) && <label className="mo-search"><Search size={16}/><input type="search" aria-label="البحث بالاسم" placeholder="ابحث بالاسم" value={query} onChange={event=>setQuery(event.target.value)}/></label>}
        <div className="mo-request-list" aria-busy={loading}>{requests.map((row,index)=>{
          const incoming=row.direction==='incoming';
          const date=Number.isFinite(Date.parse(row.createdAt||''))?row.createdAt:undefined;
          return <MotionReveal as="article" className="mo-request" key={row.id} data-request-row={row.id} delay={Math.min(index*30,90)} distance={5}>
            <button className="mo-request-profile" onClick={()=>onProfile(row.id)} aria-label={`عرض ملف ${row.person.alias}${row.person.familyManager ? '، بإدارة '+row.person.familyManager : ''}`}>
              <PersonAvatar person={row.person} source={source} className="mo-request-avatar"/>
              <span className="mo-identity"><span className="mo-person-heading"><strong>{row.person.alias}</strong><FamilyManagedIdentity manager={row.person.familyManager}/></span>
                <span>{[row.person.age>0?number.format(row.person.age):'',row.person.city].filter(Boolean).join(' · ')}</span>
                <small className="mo-request-status" data-incoming={incoming||undefined}>{incoming?'وارد':'بانتظار الرد'}{date && <time dateTime={date}>{dates.format(new Date(date))}</time>}</small></span>
            </button>
            <div className="mo-request-action">{incoming ? <div className="mo-request-decisions">
              <MotionPressButton className="mo-action mo-action-incoming" disabled={busy} onClick={()=>onAccept(row.id)} aria-label={`قبول طلب ${row.person.alias}`}><Check size={14}/>قبول</MotionPressButton>
              <MotionPressButton className="mo-action mo-action-quiet" disabled={busy} onClick={()=>onDecline(row.id)} aria-label={`رفض طلب ${row.person.alias}`}>رفض</MotionPressButton>
            </div> : <MotionPressButton className="mo-action mo-action-link" onClick={()=>onProfile(row.id)}>عرض الطلب<ArrowLeft size={14}/></MotionPressButton>}</div>
          </MotionReveal>;
        })}</div>
        {!requests.length && !error && <p className="mo-quiet-empty">{search?'ما لقينا طلبات بهالاسم.':filter==='incoming'?'ما عندك طلبات تنتظر ردّك.':filter==='outgoing'?'ما عندك طلبات مرسلة.':memberAr.requestsEmpty}</p>}
      </section>
    </>}
    <MembershipPrompt detail="قبول الطلبات متاح لك مجانًا. مع العضوية المميزة يمكنك المبادرة واكتشاف تفاصيل التوافق."/>
    <div className="mo-history"><RequestHistory source={source} title="التعارفات السابقة"/></div>
  </section>;
}
