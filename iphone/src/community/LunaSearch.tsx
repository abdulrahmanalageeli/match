import {useContext, useEffect, useId, useRef, useState, type ReactNode} from 'react';
import {Sparkles, ChevronDown, ChevronLeft, LockKeyhole} from '../BrandIcons';
import {useMembershipAccess} from '../membership/access';
import type {LunaResults} from './lunaSearchClient';
import {FamilyAccount} from '../family/managed';
import type {CommunitySource, Filters, PublicPerson} from './data';
import {nativePrivatePhoto} from './privatePhoto';
import {PersonAvatar} from '../avatars/PersonAvatar';
import {FamilyManagedIdentity} from '../family/FamilyManagedIdentity';
import './luna-search.css';

async function readPage(source:CommunitySource, options:LunaResults['options']):Promise<LunaResults> {
  if (source.lunaPage) return source.lunaPage(options);
  const [people,{lunaResultCard}] = await Promise.all([source.discover(options),import('./lunaResultCard.mjs')]);
  const nextOffset=people.length===24?(options.offset??0)+24:null;
  return {options,people:people.map(person=>lunaResultCard(person,options)),nextOffset};
}

export function LunaSearch({source,filters,open,tools}:{source:CommunitySource;filters:Filters;open:(person:PublicPerson,options:LunaResults['options'])=>void;/** Discovery's own controls, sharing Luna's bar. */tools?:ReactNode}) {
  const {tier,upgrade}=useMembershipAccess();
  const accessId=useId();
  const [expanded,setExpanded]=useState(false),[query,setQuery]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [result,setResult]=useState<LunaResults|null>(null);
  const [previousOffsets,setPreviousOffsets]=useState<number[]>([]);
  const sequence=useRef(0),lock=useRef(false);
  const heading=useRef<HTMLHeadingElement>(null),focusResults=useRef(false);
  const [opening,setOpening]=useState<string|null>(null);
  const scope=JSON.stringify(filters);
  useEffect(()=>{
    function clear(){sequence.current++;lock.current=false;setResult(null);setPreviousOffsets([]);setBusy(false);setOpening(null);setError('');}
    clear();
    return ()=>{sequence.current++;};
  },[source,tier,scope]);
  const options=result?.options;
  const needsClarification=Boolean(result?.unsupported?.length);
  useEffect(()=>{
    if(focusResults.current && result){focusResults.current=false;heading.current?.focus();}
  },[result]);
  useEffect(()=>{
    if(!options || needsClarification)return;
    let active=true, reading=false, queued=false;
    const refresh=async()=>{
      if (!active || document.hidden) return;
      if (reading) { queued=true; return; }
      reading=true; queued=false;
      const ticket=sequence.current;
      try {
        const next=await readPage(source,options);
        if(active && !queued && ticket===sequence.current)setResult(current=>current?.options===options?{...next,options}:current);
      } catch {
        if(active && !queued && ticket===sequence.current){setResult(null);setError('ما قدرنا نتأكد من الملفات المتاحة لك الآن. جرّب البحث مرة ثانية.');}
      } finally {
        reading=false;
        if(active && queued)void refresh();
      }
    };
    const stop=source.watch(()=>void refresh(), 'nonChat');
    return ()=>{active=false;stop();};
  },[source,options,needsClarification]);
  const interpretations=options?.luna.flatMap(item=>item && typeof item==='object' && 'field' in item &&
    item.field==='behavior' && 'label' in item && typeof item.label==='string' ? [item.label] : []) ?? [];
  const interpretive=interpretations.length>0;
  const matching=result?.people.filter(person=>person.matchKind!=='eligible')??[];
  const eligible=result?.people.filter(person=>person.matchKind==='eligible')??[];
  const groups=[{kind:'match',people:matching},{kind:'eligible',people:eligible}];
  const nextOffset=result?.nextOffset;
  let resultTitle='ما لقينا ملف بهالوصف';
  if(needsClarification) resultTitle='الوصف يحتاج توضيح';
  else if(matching.length) resultTitle='ملفات تناسب بحثك';
  else if(eligible.length) resultTitle='ملفات مؤهلة';
  else if(result?.nextOffset!=null || interpretive) resultTitle='ما لقينا نتيجة في الملفات اللي راجعناها';
  async function search(page?:LunaResults['options'], history:number[]=[]) {
    if(lock.current || !source.lunaSearch || tier!=='seriousness') return;
    if(page && (!result || needsClarification)) return;
    lock.current=true;setBusy(true);setError('');
    if(!page)setResult(null);
    const ticket=++sequence.current;
    try {
      const next=page?await readPage(source,page):await source.lunaSearch(query,filters);
      if(ticket===sequence.current){
        focusResults.current=Boolean(page);
        setPreviousOffsets(history);
        setResult(next);
      }
    } catch(problem) {
      if(ticket===sequence.current)setError(problem instanceof Error && /\p{Script=Arabic}/u.test(problem.message)
        ?problem.message:'تعذّر البحث مع لونا الآن. جرّب مرة ثانية.');
    }
    finally{if(ticket===sequence.current){lock.current=false;setBusy(false);}}
  }
  async function openResult(id:string) {
    if (!result || lock.current) return;
    lock.current=true;
    const ticket=++sequence.current;
    setOpening(id);setError('');
    try {
      const people=await source.discover({...result.options,subjectId:id,offset:0});
      if(ticket!==sequence.current)return;
      const person=people.find(item=>item.id===id);
      if(person)open(person,result.options);
      else {
        setResult(current=>current?{...current,people:current.people.filter(item=>item.id!==id)}:null);
        setError('هذا الملف لم يعد متاحًا.');
      }
    } catch {
      if(ticket===sequence.current)setError('تعذّر فتح الملف. حاول مجددًا.');
    } finally {
      if(ticket===sequence.current){setOpening(null);lock.current=false;}
    }
  }
  // A relative searches for the family member, so Luna asks about that person's partner.
  const familyName = useContext(FamilyAccount)?.name;
  return <section className="luna-search" aria-label="البحث مع لونا" data-with-tools={tools ? true : undefined}>
    <div className="luna-search-bar">
    <button className="luna-search-entry" data-locked={tier!=='seriousness'||undefined} type="button" aria-label="ابحث مع لونا" aria-expanded={expanded} aria-describedby={tier!=='seriousness'?accessId:undefined} onClick={()=>{if(expanded){sequence.current++;lock.current=false;setOpening(null);setBusy(false);setResult(null);setError('');}setExpanded(value=>!value);}}>
      <span className="luna-search-signature">
        <img src="/brand/wudayn-emblem-v2.png" width="24" height="24" alt=""/>
        <strong>لونا</strong>
      </span>
      <span className="luna-search-prompt">{familyName ? (tools ? `وش يناسب ${familyName}؟` : `وش يهمّكم في شريك ${familyName}؟`) : tools ? 'وش تبي في شريكك؟' : 'وش يهمّك في شريك حياتك؟'}</span>
      {tier!=='seriousness'
        ? <span id={accessId} className="luna-search-access"><LockKeyhole size={tools ? 15 : 12}/><span><span className="mi-sr-only">يتطلب </span>وسام الجدية</span></span>
        : <ChevronDown size={15} className="luna-search-chevron"/>}
    </button>
    {tools}
    </div>
    {expanded&&<div className="luna-search-conversation">
      {tier!=='seriousness'?<div className="luna-search-upgrade"><p>البحث حسب الوصف متاح مع وسام الجدية.</p><button className="f-primary" onClick={()=>upgrade("seriousness")}>اكتشف وسام الجدية</button></div>:!source.lunaSearch?<p role="status">البحث متاح عند تسجيل الدخول بحساب عضوية حقيقي.</p>:<>
        <form onSubmit={event=>{event.preventDefault();void search();}}>
          <label htmlFor="luna-discovery-query">تفضيلاتك</label>
          <textarea id="luna-discovery-query" rows={2} maxLength={600} minLength={3} required value={query} disabled={busy||opening!==null} onChange={event=>{setQuery(event.target.value);setResult(null);setError('');}} placeholder="مثلًا: شخص من الرياض ذكر التصوير في نبذته"/>
          <div className="luna-search-compose"><small dir={query.length>530?'ltr':'rtl'}>{query.length>530?`${query.length} / 600`:'٣٠ بحثًا في اليوم'}</small><button disabled={busy||opening!==null||query.trim().length<3} type="submit"><Sparkles size={16}/>{busy?'لونا تبحث…':'بحث'}</button></div>
        </form>
        {error&&<p role="alert" className="flow-error">{error}</p>}
        {busy&&<p role="status" className="luna-search-loading">جارٍ البحث…</p>}
        {result&&<section className="luna-search-results" aria-live="polite" aria-label="نتائج البحث">
          <header><h3 ref={heading} tabIndex={-1}>{resultTitle}</h3>
            {!needsClarification&&result.people.length>0&&<small>{result.options.mode==='recommended'?'من ترشيحاتك':result.options.eligibleOnly?'ضمن جميع الملفات المؤهلة':'من اكتشف'}</small>}
          </header>
          {needsClarification?<p>لونا ما قدرت تتحقق من هالجزء من وصفك «{result.unsupported?.join('، ')}». عدّل الوصف وجرّب مرة ثانية.</p>:<>
            {interpretive&&<p>بحثت لونا عن مواقف تدعم هالوصف «{interpretations.join('، ')}».</p>}
            {!result.people.length&&result.nextOffset==null&&result.options.mode!=='recommended'&&<p>جرّب تبحث بتفاصيل أقل.</p>}
            {groups.map(({kind,people})=>people.length>0&&<div key={kind} className="luna-search-result-group">
              {kind==='eligible'&&<>
                {matching.length>0&&<h4>ملفات مؤهلة</h4>}
                <p>ما لقينا في ملفاتهم ما يؤكد هالتفضيلات.</p>
              </>}
              <ul>{people.map(person=><li key={person.id}>
                <button type="button" className="luna-search-person" aria-busy={opening===person.id||undefined} disabled={busy||opening!==null} onClick={()=>void openResult(person.id)}>
                  <PersonAvatar person={person} source={source} protectedDiscovery={nativePrivatePhoto()} showMembership={false}/>
                  <span className="luna-result-copy">
                    <span className="luna-result-heading"><strong>{person.alias}</strong><FamilyManagedIdentity manager={person.familyManager}/></span>
                    {result.options.mode==='recommended'&&person.recommendationKind==='close'&&<span className="df-close-recommendation">ترشيح قريب</span>}
                    {!!person.matchReasons?.length&&<small>{person.matchReasons.join(' · ')}</small>}
                  </span>{opening===person.id?<small role="status">جارٍ الفتح…</small>:<ChevronLeft size={16} aria-hidden="true"/>}
                </button>
              </li>)}</ul>
            </div>)}
            {(previousOffsets.length>0||result.nextOffset!=null||result.options.mode==='recommended')&&<div className="luna-search-result-actions">
              {previousOffsets.length>0&&<button className="btn-secondary" type="button" disabled={busy||opening!==null} onClick={()=>void search({...result.options,offset:previousOffsets.at(-1)},previousOffsets.slice(0,-1))}>النتائج السابقة</button>}
              {nextOffset!=null&&<button className="btn-secondary" type="button" disabled={busy||opening!==null} onClick={()=>void search({...result.options,offset:nextOffset},[...previousOffsets,result.options.offset??0])}>عرض نتائج أكثر</button>}
              {result.options.mode==='recommended'&&<button className="btn-secondary" type="button" disabled={busy||opening!==null} onClick={()=>void search({...result.options,mode:'all',eligibleOnly:true,offset:0})}>ابحث في جميع الملفات المؤهلة</button>}
            </div>}
          </>}
        </section>}
      </>}
    </div>}
  </section>;
}
