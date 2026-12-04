import {useContext, useEffect, useId, useMemo, useRef, useState, type ReactNode} from 'react';
import {Sparkles, ChevronDown, ChevronLeft, LockKeyhole, X} from '../BrandIcons';
import {useMembershipAccess} from '../membership/access';
import type {LunaResults} from './lunaSearchClient';
import {FamilyAccount} from '../family/managed';
import type {CommunitySource, Filters, PublicPerson} from './data';
import {nativePrivatePhoto} from './privatePhoto';
import {PersonAvatar} from '../avatars/PersonAvatar';
import {FamilyManagedIdentity} from '../family/FamilyManagedIdentity';
import {ViewerSearch} from './chatBridge';
import {feedback} from '../feedback/haptics';
import {forgetSearches, lunaStarters, planChips, planIsEmpty, readRecent, relaxations, rememberSearch, type LunaOptions, type RecentSearch} from './lunaPlan';
import './luna-search.css';

const ar=new Intl.NumberFormat('ar-SA');
// The age and city already sit beside the name; a reason that only repeats them adds nothing.
const reasonsFor=(person:LunaResults['people'][number])=>(person.matchReasons??[]).filter(reason=>!(typeof person.fitPercent==='number'&&/^توافقكما /u.test(reason))).filter(reason=>!person.facts
  ||!(/^مدينة الإقامة: /u.test(reason)&&person.facts.includes(reason.slice('مدينة الإقامة: '.length)))&&!(/^العمر \S+ سنة$/u.test(reason)&&person.facts.includes(reason.slice('العمر '.length))));
async function readPage(source:CommunitySource, options:LunaResults['options']):Promise<LunaResults> {
  if (source.lunaPage) return source.lunaPage(options);
  const [people,{lunaResultCard}] = await Promise.all([source.discover(options),import('./lunaResultCard.mjs')]);
  const nextOffset=people.length===24?(options.offset??0)+24:null;
  return {options,people:people.map(person=>lunaResultCard(person,options)),nextOffset};
}

export function LunaSearch({source,filters,open,tools}:{source:CommunitySource;filters:Filters;open:(person:PublicPerson,options:LunaResults['options'])=>void;/** Discovery's own controls, sharing Luna's bar. */tools?:ReactNode}) {
  const {tier,upgrade}=useMembershipAccess();
  const searchable=tier==='seriousness'||tier==='premium';
  const accessId=useId();
  const [expanded,setExpanded]=useState(false),[query,setQuery]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  const [result,setResult]=useState<LunaResults|null>(null);
  const [previousOffsets,setPreviousOffsets]=useState<number[]>([]);
  const sequence=useRef(0),lock=useRef(false);
  const heading=useRef<HTMLHeadingElement>(null),focusResults=useRef(false);
  const [opening,setOpening]=useState<string|null>(null);
  const viewer=useContext(ViewerSearch);
  // A relative searches for the family member, so Luna asks about that person's partner.
  const familyName = useContext(FamilyAccount)?.name;
  const [recent,setRecent]=useState<RecentSearch[]>([]);
  const [change,setChange]=useState('');
  // The words behind the plan on screen; a later change is read beside them.
  const planQuery=useRef('');
  type Relaxed={key:string;label:string;action:'soften'|'remove';options:LunaOptions;count:number;more:boolean};
  const [relaxed,setRelaxed]=useState<Relaxed[]|'checking'|null>(null);
  const field=useRef<HTMLTextAreaElement>(null);
  const scope=JSON.stringify(filters);
  useEffect(()=>{if(expanded)setRecent(readRecent(viewer?.scope));},[expanded,viewer?.scope]);
  useEffect(()=>{
    function clear(){sequence.current++;lock.current=false;setResult(null);setPreviousOffsets([]);setBusy(false);setOpening(null);setError('');setChange('');setRelaxed(null);}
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
  // `page` reads an existing plan (paging, an edited plan, a recent search): no request to Luna and
  // none of the day's searches. `refine` sends a change beside the words behind the current plan.
  async function search(page?:LunaResults['options'], history:number[]=[], {saved=false,refine,edited}:{saved?:boolean;refine?:string;edited?:string}={}) {
    if(lock.current || !source.lunaSearch || !searchable) return;
    if(page && !saved && (!result || needsClarification)) return;
    lock.current=true;setBusy(true);setError('');setRelaxed(null);
    if(!page)setResult(null);
    const ticket=++sequence.current;
    try {
      const words=refine?(planQuery.current+'، '+refine).slice(0,600):query.trim();
      const next=page?await readPage(source,page):await source.lunaSearch(refine??query,filters,refine?planQuery.current:undefined);
      if(ticket===sequence.current){
        focusResults.current=Boolean(page)||Boolean(refine);
        setPreviousOffsets(history);
        setResult(next);
        // A plan edited by hand replaces the saved one, so reopening it gives what the member ended with.
        if(edited!==undefined&&!next.unsupported?.length){rememberSearch(viewer?.scope,planQuery.current,next.options,edited);setRecent(readRecent(viewer?.scope));}
        if(!page){
          planQuery.current=words;
          if(refine){setQuery(words);setChange('');}
          if(!next.unsupported?.length){rememberSearch(viewer?.scope,words,next.options);setRecent(readRecent(viewer?.scope));}
        }
      }
    } catch(problem) {
      if(ticket===sequence.current)setError(problem instanceof Error && /\p{Script=Arabic}/u.test(problem.message)
        ?problem.message:'تعذّر البحث مع لونا الآن. جرّب مرة ثانية.');
    }
    finally{if(ticket===sequence.current){lock.current=false;setBusy(false);}}
  }
  // Nobody matched: find which single condition hides people, by reading the same plan with it loosened.
  const empty=Boolean(result)&&!needsClarification&&!result!.people.length&&result!.nextOffset==null&&!busy;
  useEffect(()=>{
    // Within recommendations the first way out keeps every condition: searching all eligible profiles.
    if(!empty||!options||options.mode==='recommended'){setRelaxed(null);return;}
    const candidates=relaxations(options);
    if(!candidates.length){setRelaxed(null);return;}
    let active=true;
    setRelaxed('checking');
    // Each probe can read several directory pages, so read two at a time, stop once three ways out are
    // found, and try "every condition as a preference" only when no single change is enough.
    const probe=async(candidate:typeof candidates[number])=>{
      try{const page=await readPage(source,candidate.options);return {...candidate,options:page.options,count:page.people.length,more:page.nextOffset!=null};}
      catch{return {...candidate,count:0,more:false};}
    };
    void (async()=>{
      const singles=candidates.filter(item=>item.key!=='all'), all=candidates.find(item=>item.key==='all');
      const found:Relaxed[]=[];
      for(let at=0;at<singles.length&&active&&found.length<3;at+=2){
        for(const result of await Promise.all(singles.slice(at,at+2).map(probe)))if(result.count>0)found.push(result);
      }
      if(active&&!found.length&&all){const result=await probe(all);if(result.count>0)found.push(result);}
      if(active)setRelaxed(found);
    })();
    return ()=>{active=false;};
  },[empty,options,source]);
  const chips=useMemo(()=>options&&!needsClarification?planChips(options):[],[options,needsClarification]);
  const starters=useMemo(()=>lunaStarters(viewer,Boolean(familyName)),[viewer,familyName]);
  // An edit made by hand is added to the words behind the plan, so a later change to Luna keeps it.
  function editPlan(next:LunaOptions,note:string){
    feedback('selection');
    const from=planQuery.current;
    planQuery.current=(planQuery.current+'، '+note).slice(0,600);
    if(planIsEmpty(next)){sequence.current++;setResult(null);setRelaxed(null);setPreviousOffsets([]);return;}
    void search(next,[],{edited:from});
  }
  function openRecent(item:RecentSearch){
    feedback('selection');
    setQuery(item.query);planQuery.current=item.query;
    void search({mode:'all',...filters,...(filters.mode==='recommended'&&{includeCloseRecommendations:true}),eligibleOnly:true,luna:item.luna,lunaFields:item.lunaFields,offset:0},[], {saved:true});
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
  return <section className="luna-search" aria-label="البحث مع لونا" data-with-tools={tools ? true : undefined}>
    <div className="luna-search-bar">
    <button className="luna-search-entry" data-locked={!searchable||undefined} type="button" aria-label="ابحث مع لونا" aria-expanded={expanded} aria-describedby={!searchable?accessId:undefined} onClick={()=>{if(expanded){sequence.current++;lock.current=false;setOpening(null);setBusy(false);setResult(null);setError('');}setExpanded(value=>!value);}}>
      <span className="luna-search-signature">
        <img src="/brand/wudayn-emblem-v2.png" width="24" height="24" alt=""/>
        <strong>لونا</strong>
      </span>
      <span className="luna-search-prompt">{familyName ? (tools ? `وش يناسب ${familyName}؟` : `وش يهمّكم في شريك ${familyName}؟`) : tools ? 'وش تبي في شريكك؟' : 'وش يهمّك في شريك حياتك؟'}</span>
      {!searchable
        ? <span id={accessId} className="luna-search-access"><LockKeyhole size={tools ? 15 : 12}/><span><span className="mi-sr-only">يتطلب </span>المميزة</span></span>
        : <ChevronDown size={15} className="luna-search-chevron"/>}
    </button>
    {tools}
    </div>
    {expanded&&<div className="luna-search-conversation">
      {!searchable?<><div className="luna-search-upgrade"><p>البحث حسب الوصف متاح مع العضوية المميزة، ٣ بحوث في اليوم، و٣٠ مع وسام الجدية.</p><button className="f-primary" onClick={()=>upgrade("premium")}>اكتشف العضوية المميزة</button></div>
        <div className="luna-search-preview"><p>اكتب اللي تبيه بكلامك، ولونا تفهمه وتعرض لك من يناسبه. مثلًا:</p>
          <ul>{starters.slice(0,3).map(idea=><li key={idea}>«{idea}»</li>)}</ul></div></>:!source.lunaSearch?<p role="status">البحث متاح عند تسجيل الدخول بحساب عضوية حقيقي.</p>:<>
        <form onSubmit={event=>{event.preventDefault();void search();}}>
          <label htmlFor="luna-discovery-query">تفضيلاتك</label>
          <textarea ref={field} id="luna-discovery-query" rows={2} maxLength={600} minLength={3} required value={query} disabled={busy||opening!==null} onChange={event=>{setQuery(event.target.value);setResult(null);setRelaxed(null);setError('');}} placeholder="مثلًا: شخص من الرياض ذكر التصوير في نبذته"/>
          <div className="luna-search-compose"><small dir={query.length>530?'ltr':'rtl'}>{query.length>530?`${query.length} / 600`:tier==='seriousness'?'٣٠ بحثًا في اليوم':'٣ بحوث في اليوم'}</small><button disabled={busy||opening!==null||query.trim().length<3} type="submit"><Sparkles size={16}/>{busy?'لونا تبحث…':'بحث'}</button></div>
        </form>
        {!result&&!busy&&!query.trim()&&<div className="luna-search-ideas">
          <section aria-labelledby={accessId+'-ideas'}>
            <h3 id={accessId+'-ideas'}>{familyName?'أفكار للبحث':'أفكار لك'}</h3>
            <ul>{starters.map(idea=><li key={idea}><button type="button" onClick={()=>{feedback('selection');setQuery(idea);field.current?.focus();}}>{idea}</button></li>)}</ul>
          </section>
          {recent.length>0&&<section aria-labelledby={accessId+'-recent'}>
            <header><h3 id={accessId+'-recent'}>بحوثك الأخيرة</h3><button type="button" className="luna-search-forget" onClick={()=>{forgetSearches(viewer?.scope);setRecent([]);}}>مسح</button></header>
            <p>فتحها من جديد يعرض أحدث الملفات بدون ما ينقص من بحوث اليوم.</p>
            <ul className="luna-search-recent">{recent.map(item=><li key={item.at}><button type="button" disabled={opening!==null} onClick={()=>openRecent(item)}><span>{item.query}</span><ChevronLeft size={16} aria-hidden="true"/></button></li>)}</ul>
          </section>}
        </div>}
        {error&&<p role="alert" className="flow-error">{error}</p>}
        {busy&&<p role="status" className="luna-search-loading">{result?'جارٍ تحديث النتائج…':'لونا تبحث…'}</p>}
        {result&&<section className="luna-search-results" aria-live="polite" aria-label="نتائج البحث">
          <header><h3 ref={heading} tabIndex={-1}>{resultTitle}</h3>
            {!needsClarification&&result.people.length>0&&<small>{result.options.mode==='recommended'?'من ترشيحاتك':result.options.eligibleOnly?'ضمن جميع الملفات المؤهلة':'من اكتشف'}</small>}
          </header>
          {needsClarification?<p>لونا ما قدرت تتحقق من هالجزء من وصفك «{result.unsupported?.join('، ')}». عدّل الوصف وجرّب مرة ثانية.</p>:<>
            {chips.length>0&&<div className="luna-search-plan">
              <h4 id={accessId+'-plan'}>اللي فهمته لونا</h4>
              <ul aria-labelledby={accessId+'-plan'}>{chips.map(chip=><li key={chip.key} data-kind={chip.kind}>
                <span><small>{chip.kind==='must'?'شرط':chip.kind==='prefer'?'تفضيل':'استبعاد'}</small>{chip.label}</span>
                <button type="button" aria-label={`إزالة ${chip.kind==='must'?'شرط':chip.kind==='prefer'?'تفضيل':'استبعاد'} ${chip.label}`} disabled={busy||opening!==null} onClick={()=>editPlan(chip.without,`بدون «${chip.label}»`)}><X size={14} aria-hidden="true"/></button>
              </li>)}</ul>
            </div>}
            {interpretive&&<p>بحثت لونا عن مواقف تدعم هالوصف «{interpretations.join('، ')}».</p>}
            {empty&&relaxed==='checking'&&<p role="status">لونا تشوف أي شرط يضيّق النتائج…</p>}
            {empty&&Array.isArray(relaxed)&&relaxed.length>0&&<div className="luna-search-relax">
              <p>ما فيه ملف يجمع كل الشروط. اختر تعديلًا واحدًا:</p>
              <ul>{relaxed.map(item=><li key={item.key}><button type="button" disabled={busy||opening!==null} onClick={()=>editPlan(item.options,item.key==='all'?'وكل الشروط تفضيلات لا شروط':item.action==='soften'?`و«${item.label}» تفضيل لا شرط`:`بدون استبعاد «${item.label}»`)}>
                <span>{item.key==='all'?'خلّ كل الشروط تفضيلات':item.action==='soften'?<>خلّ «{item.label}» تفضيلًا بدل شرط</>:<>بدون استبعاد «{item.label}»</>}</span>
                <b>{item.more?`أكثر من ${ar.format(item.count)}`:ar.format(item.count)} {item.count>10?'ملفًا':item.count>2?'ملفات':item.count===2?'ملفان':'ملف'}</b>
              </button></li>)}</ul>
            </div>}
            {empty&&Array.isArray(relaxed)&&!relaxed.length&&<p>حتى مع تخفيف الشروط ما فيه ملف مناسب الآن. جرّب وصفًا مختلفًا.</p>}
            {empty&&relaxed===null&&result.options.mode!=='recommended'&&<p>جرّب تبحث بتفاصيل أقل.</p>}
            {groups.map(({kind,people})=>people.length>0&&<div key={kind} className="luna-search-result-group">
              {kind==='eligible'&&<>
                {matching.length>0&&<h4>ملفات مؤهلة</h4>}
                <p>ما لقينا في ملفاتهم ما يؤكد هالتفضيلات.</p>
              </>}
              <ul>{people.map(person=><li key={person.id}>
                <button type="button" className="luna-search-person" aria-busy={opening===person.id||undefined} disabled={busy||opening!==null} onClick={()=>void openResult(person.id)}>
                  <PersonAvatar person={person} source={source} protectedDiscovery={nativePrivatePhoto()} showMembership={false}/>
                  <span className="luna-result-copy">
                    <span className="luna-result-heading"><strong>{person.alias}</strong>{person.facts&&<span className="luna-result-facts">{person.facts}</span>}<FamilyManagedIdentity manager={person.familyManager}/></span>
                    {result.options.mode==='recommended'&&person.recommendationKind==='close'&&<span className="df-close-recommendation">ترشيح قريب</span>}
                    {reasonsFor(person).length>0&&<small>{reasonsFor(person).join(' · ')}</small>}
                  </span>
                  {typeof person.fitPercent==='number'&&<span className="luna-result-fit"><span className="mi-sr-only">التوافق </span>{ar.format(person.fitPercent)}٪</span>}
                  {opening===person.id?<small role="status">جارٍ الفتح…</small>:<ChevronLeft size={16} aria-hidden="true"/>}
                </button>
              </li>)}</ul>
            </div>)}
            {planQuery.current&&<form className="luna-search-refine" onSubmit={event=>{event.preventDefault();if(change.trim().length>=3)void search(undefined,[],{refine:change.trim()});}}>
              <label htmlFor={accessId+'-change'}>غيّر أو أضف على بحثك</label>
              <div><input id={accessId+'-change'} type="text" enterKeyHint="search" maxLength={200} value={change} disabled={busy||opening!==null} onChange={event=>setChange(event.target.value)} placeholder="مثلًا: لكن في جدة، ويا ليت تحب السفر"/>
              <button type="submit" disabled={busy||opening!==null||change.trim().length<3}>عدّل</button></div>
            </form>}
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
