import { usePublishedCopy } from '../publishing/PublicationCenter';
import { useEffect, useId, useRef, useState } from 'react';
import { BookOpen, ChevronLeft, CircleHelp, Search, X } from "../BrandIcons";
import { helpTopics, searchGuide, type HelpTopic } from './guide';
import './help.css';
import { FeatureOverview, GuideAnswerPreview } from './FeatureOverview';
import { SupportContact } from './SupportContact';

export function HelpButton({topic='all',label='دليلك في وُدَين',logo=false}:{topic?:HelpTopic;label?:string;
 /** Show the Wudayn emblem in a glowing ring instead of the text link; the label stays as its accessible name. */
 logo?:boolean}){
 const [open,setOpen]=useState(false);
 return <>{logo
  ? <button className="nf-help-logo" type="button" onClick={()=>setOpen(true)} aria-haspopup="dialog" aria-label={label}><i aria-hidden="true"/><img src="/brand/wudayn-emblem-v2.png" width="18" height="21" alt=""/></button>
  : <button className="nf-help-link" type="button" onClick={()=>setOpen(true)} aria-haspopup="dialog"><CircleHelp size={15} aria-hidden="true"/>{label}</button>}
  {open&&<HelpCenter initialTopic={topic} close={()=>setOpen(false)}/>}</>;
}
export function HelpCenter({initialTopic='all',close}:{initialTopic?:HelpTopic;close:()=>void}){
 const [tour,setTour]=useState(false);
 const tourButton=useRef<HTMLButtonElement>(null);
 function finishTour(){setTour(false);requestAnimationFrame(()=>tourButton.current?.focus({preventScroll:true}));}
 const [topic,setTopic]=useState<HelpTopic>(initialTopic),[query,setQuery]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null);const titleId=useId();
 useEffect(()=>{const el=dialog.current;el?.showModal();heading.current?.focus({preventScroll:true});return()=>el?.close();},[]);
 const intro=usePublishedCopy('help.intro','');
 const results=searchGuide(topic,query);
 return <dialog ref={dialog} className="nf-help" dir="rtl" aria-label={tour?'جولة في وُدَين':undefined} aria-labelledby={tour?undefined:titleId} onCancel={e=>{e.preventDefault();close();}}>
  {tour?<FeatureOverview replay close={finishTour}/>:<>
  <header className="nf-guide-heading"><BookOpen size={22} aria-hidden="true"/><h2 ref={heading} tabIndex={-1} id={titleId}>دليلك في وُدَين</h2><button className="icon-btn" onClick={close} aria-label="إغلاق الدليل"><X size={19}/></button></header>{intro && <p className="nf-help-intro">{intro}</p>}
  <button ref={tourButton} type="button" className="wd-guide-replay" onClick={()=>setTour(true)}>
    <img src="/brand/guide/discovery-screen.png" alt="" width="52" height="76"/>
    <span>جولة في وُدَين<small>بالصور من داخل التطبيق</small></span><ChevronLeft size={16} aria-hidden="true"/>
  </button>
  <label className="nf-help-search"><Search size={17}/><input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="مثل: الحصرية، الصور، المكالمات…" aria-label="ابحث في دليل وُدَين" maxLength={100}/>{query&&<button onClick={()=>setQuery('')} aria-label="مسح بحث الدليل"><X size={15}/></button>}</label>
  <div className="nf-help-topics" role="group" aria-label="مواضيع الدليل">{helpTopics.map(t=><button key={t.id} aria-pressed={topic===t.id} onClick={()=>setTopic(t.id)}>{t.label}</button>)}</div>
  <p className="nf-help-count" role="status">{new Intl.NumberFormat('ar').format(results.length)} إجابة{topic!=='all'&&query?' في هذا القسم':''}</p>
  <div className="nf-help-answers" key={topic}>{results.map(item=><details key={item.id}><summary>{item.q}</summary><p>{item.a}</p><GuideAnswerPreview answerId={item.id}/></details>)}</div>
  {!results.length&&<div className="nf-help-empty"><CircleHelp size={24}/><h3>لنجرّب صياغة أبسط</h3><p>ابحث بكلمة مثل «صور» أو «مدة»، أو اعرض جميع الأقسام.</p><button className="btn-secondary" onClick={()=>{setQuery('');setTopic('all');}}>عرض جميع الإجابات</button></div>}
  <SupportContact />
  </>}
 </dialog>;
}
