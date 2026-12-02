import memberAr, { durationLabel } from '../member-copy.ts';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Sculpture } from '../ui/Sculpture';
import { CalendarDays, ChevronDown, ChevronLeft, Feather, LockKeyhole, LogOut, Phone, Users, X } from "../BrandIcons";
import type { CommunitySource, SeriousnessAgreement } from './data';
import './conversation-agreement.css';
import { HelpButton } from '../help/HelpCenter';
import { SuccessNotice } from './SuccessNotice';
import { FamilyContactReveal } from './FamilyContact';
const deadlineFormat=new Intl.DateTimeFormat('ar-SA',{day:'numeric',month:'long',year:'numeric',numberingSystem:'arab',calendar:'gregory',hour:'numeric',minute:'2-digit'});
const shortDeadlineFormat=new Intl.DateTimeFormat('ar-SA',{day:'numeric',month:'long',numberingSystem:'arab',calendar:'gregory'});
const daysFormat=new Intl.NumberFormat('ar-SA',{numberingSystem:'arab'});
const signedExclusive=(pact:SeriousnessAgreement)=>Boolean(pact.exclusive && pact.womanSignedAt && pact.manSignedAt);

export function ConversationAgreement({source,requestId,onAllowed,onEnd,onJourney,onFamilyContact,openDetails,hasHistory,noticeSlot,peerAlias,journeyStage,journeyLine}:{source:CommunitySource;requestId:string;onAllowed:(allowed:boolean)=>void;onEnd?:()=>void;onJourney?:()=>void;onFamilyContact?:()=>void;openDetails?:boolean|number;hasHistory?:boolean;noticeSlot?:HTMLElement|null;peerAlias?:string;journeyStage?:number|null;journeyLine?:(detail?:string)=>ReactNode}){
 const [agreement,setAgreement]=useState<SeriousnessAgreement|null>(null),[days,setDays]=useState(14),[busy,setBusy]=useState(false),[error,setError]=useState(''),[expanded,setExpanded]=useState(false);
 const [loadError,setLoadError]=useState(false),[retry,setRetry]=useState(0),[reading,setReading]=useState(false);
 const [signature,setSignature]=useState<{requestId:string;name?:string;revision:number}|null>(null);
 useEffect(()=>{
   if(!signature)return;
   const timer=setTimeout(()=>setSignature(null),3400);
   return ()=>clearTimeout(timer);
 },[signature]);
 const revision=useRef(0),saving=useRef(false);
 const applyAgreement=useCallback((next:SeriousnessAgreement)=>{
   const expired=!signedExclusive(next) && next.status==='accepted' && next.deadline && Date.parse(next.deadline)<=Date.now();
   const current=expired?{...next,status:'expired' as const}:next;
   setAgreement(current);
   setLoadError(false);
   onAllowed(current.status==='accepted'||current.status==='family'||(current.status==='expired'&&signedExclusive(current)));
 },[onAllowed]);
 useEffect(()=>{
   const read=source.agreement;
   if(!read){onAllowed(true);return;}
   let active=true;
   let inFlight:number|null=null;
   let readTimeout:ReturnType<typeof setTimeout>;
   const refresh=async(initial=false)=>{
     if(inFlight!==null||saving.current||(!initial&&document.hidden))return;
     const version=++revision.current;
     inFlight=version;
     const unavailable=()=>{
       if(active && version===revision.current){setLoadError(true);onAllowed(false);}
     };
     // The session lookup can stall before the RPC's network timeout starts.
     const timeout=setTimeout(()=>{
       if(!active || inFlight!==version)return;
       unavailable();
       if(version===revision.current)revision.current++;
       inFlight=null;
     },15_000);
     readTimeout=timeout;
     try{
       const next=await read(requestId);
       if(active && version===revision.current)applyAgreement(next);
     }catch{
       unavailable();
     }finally{
       clearTimeout(timeout);
       if(inFlight===version)inFlight=null;
     }
   };
   // A chat opened during iOS resume can mount before its first visible event.
   void refresh(true);
   const refreshVisible=()=>{void refresh();};
   const stop=source.watch(refreshVisible),timer=setInterval(refreshVisible,15000);
   document.addEventListener('visibilitychange',refreshVisible);
   window.addEventListener('online',refreshVisible);
   return ()=>{
     active=false;revision.current++;
     stop();clearTimeout(readTimeout);clearInterval(timer);
     document.removeEventListener('visibilitychange',refreshVisible);
     window.removeEventListener('online',refreshVisible);
   };
 },[source,requestId,onAllowed,applyAgreement,retry]);
 useEffect(()=>{if(openDetails)setExpanded(true);},[openDetails]);
 useEffect(()=>{if(agreement?.days)setDays(agreement.days);},[agreement?.proposalId,agreement?.days]);
 useEffect(()=>{
   if(agreement?.status!=='accepted'||signedExclusive(agreement)||!agreement.deadline)return;
   const deadline=Date.parse(agreement.deadline);
   let timer:ReturnType<typeof setTimeout>;
   function check(){
     clearTimeout(timer);
     const left=deadline-Date.now();
     if(left>0){timer=setTimeout(check,Math.min(left,2147483647));return;}
     setAgreement(current=>current?.status==='accepted'&&current.deadline===agreement?.deadline?{...current,status:'expired'}:current);
     onAllowed(false);
   }
   check();document.addEventListener('visibilitychange',check);
   return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',check);};
 },[agreement?.deadline,agreement?.status,agreement?.exclusive,onAllowed]);
 async function submit(action:'propose'|'accept'|'family_propose'|'family_accept'|'family_clear'|'extend'|'extension_accept',confirmed=false){
  if(!source.agree||saving.current)return;
  saving.current=true;
  const version=++revision.current;
  setBusy(true);setError('');
  try{
    const payload=action==='extend'?{days:7}:action==='extension_accept'?{proposalId:agreement?.extension?.id}:action==='propose'?{days,signed:confirmed}:action==='accept'?{proposalId:agreement?.proposalId,signed:confirmed}:{confirmed:true,proposalId:agreement?.familyProposalId};
    const next=await source.agree(requestId,action,payload);
    if(version===revision.current){
      applyAgreement(next);
      if(action==='propose'||action==='accept')setSignature({requestId,name:next.mineName||agreement?.mineName,revision:version});
    }
  }catch(e){
    if(version===revision.current)setError(e instanceof Error?e.message:'تعذّر حفظ الاتفاق.');
  }finally{saving.current=false;setBusy(false);}

 }
 if(!source.agreement)return null;
 if(loadError || !agreement) {
   const pending=<section className="cm-agreement cm-agreement-pending" aria-label="حالة تحميل ميثاق التعارف">
    <header className="cm-agreement-hero"><span className="cm-agreement-mark"><Feather size={22}/></span><h2>ميثاق التعارف</h2></header>
    {loadError ? <><p role="alert">تعذّر تحميل الميثاق. أعد المحاولة لمتابعة التعارف.</p><button className="btn-secondary" onClick={()=>{setLoadError(false);setRetry(n=>n+1);}}>إعادة تحميل الاتفاق</button></>
     : <div className="cm-agreement-placeholder" role="status" aria-label="جارٍ تحميل ميثاق التعارف" aria-busy="true"><span/><span/></div>}
   </section>;
   return noticeSlot?createPortal(pending,noticeSlot):pending;
 }
 const remaining=agreement.deadline?Date.parse(agreement.deadline)-Date.now():null;
 const dueSoon=remaining!==null&&remaining>0&&remaining<=86400000;
 const allowed=agreement.status==='accepted'||agreement.status==='family'||(agreement.status==='expired'&&signedExclusive(agreement)),woman=agreement.actor==='reham';
 const myName=agreement.mineName,peerName=agreement.peerName||peerAlias||(woman?'شريكك':'شريكتك');
 const womanName=woman?(myName||'أنتِ'):peerName,manName=woman?peerName:(myName||'أنت');
 const date=agreement.deadline?deadlineFormat.format(new Date(agreement.deadline)):'';
 const mine=agreement.familyAgreed?.[agreement.actor],peer=agreement.familyAgreed?.[woman?'abdulrahman':'reham'];
 const reachedFamily=journeyStage===2;
 const familyAgreed=reachedFamily || agreement.status==='family';
 const expired=agreement.status==='expired';
 const shareContact=woman && agreement.womanSignedAt && agreement.manSignedAt && remaining!==null && remaining<=0
   && !agreement.hasFamilyContact && onFamilyContact
   ? expired&&!allowed
     ? <button type="button" className="cm-expiry-link" onClick={onFamilyContact}><Phone size={17} aria-hidden="true"/>مشاركة رقم الأهل<ChevronLeft size={15} aria-hidden="true"/></button>
     : <button type="button" className="btn-secondary" onClick={onFamilyContact}><Users size={16}/> مشاركة رقم الأهل</button>
   : null;
 const proposed=agreement.status==='proposed';
 const title=expired?'انتهت مدة ميثاق التعارف':proposed
   ? woman?'أرسلتِ ميثاق التعارف':`أرسلت ${peerName} ميثاق التعارف`
   : woman?'اختاري مدة التعارف':'بانتظار ميثاق التعارف';
 const decisions=[
   agreement.extension && (agreement.extension.actor===agreement.actor
     ? 'أرسلت اقتراح التمديد، وبانتظار رد الطرف الآخر.'
     : `وصلك اقتراح لتمديد المدة ${durationLabel(agreement.extension.days)}.`),
   !familyAgreed && mine && !peer && 'أرسلت طلب التواصل العائلي، وبانتظار الرد.',
   !familyAgreed && peer && !mine && 'وصلك طلب للتواصل العائلي.',
 ].filter(Boolean).join(' ');
 const description=expired
   ? [reachedFamily?'اتفقتما على التواصل مع الأهل. يمكنكما مراجعة خيار الحصرية.':'الخطوة الجاية هي التعارف الحصري، إذا وافقتوا عليه أنتم الاثنين.',decisions].filter(Boolean).join(' ')
   : proposed ? `المدة المقترحة: ${durationLabel(agreement.days)}.`
   : woman?'اختاري المدة ووقّعي الميثاق ليراجعه الطرف الآخر.':`سيظهر الميثاق هنا بعد أن تحدد ${peerName} مدة التعارف وتوقّع عليه.`;
 function decisionNotice(heading:string,body:string,action:string){
   const notice=<aside className="cm-agreement-notice" aria-label="حالة ميثاق التعارف">
     <span className="cm-agreement-seal" aria-hidden="true">{expired?<CalendarDays size={22}/>:<Feather size={22}/>}</span>
     <div className="cm-agreement-notice-copy" role="status"><h3>{heading}</h3><p>{body}</p></div>
     <button type="button" onClick={()=>setExpanded(value=>!value)} aria-expanded={expanded}>{expanded?'إخفاء التفاصيل':action}<ChevronLeft size={15} aria-hidden="true"/></button>
   </aside>;
   return noticeSlot?createPortal(notice,noticeSlot):notice;
 }
 const currentFamilyAction=mine || agreement.status==='family' ? 'سحب موافقتي على التواصل العائلي' : 'رفض طلب التواصل العائلي';
 const previousFamilyAction=agreement.status==='family' ? 'سحب موافقتي على طلب الميثاق السابق' : 'إلغاء طلب الميثاق السابق';
 const familyActions=<>
   {journeyStage!==null && !familyAgreed && !mine && <button className="btn-primary" disabled={busy} onClick={()=>void submit(peer?'family_accept':'family_propose')}>{peer?'الموافقة على التواصل العائلي':'اقتراح التواصل العائلي'}</button>}
   {(mine||peer||agreement.status==='family') && <button className="btn-secondary" disabled={busy} onClick={()=>void submit('family_clear')}>{reachedFamily?previousFamilyAction:currentFamilyAction}</button>}
   {!familyAgreed && mine && !peer && <p>بانتظار قرار الطرف الآخر.</p>}
 </>;
 const sharedNumber=agreement.hasFamilyContact && <FamilyContactReveal source={source} requestId={requestId}/>;
 const familyStatus=<SuccessNotice quiet title="اتفقتما على التواصل مع الأهل" detail={agreement.hasFamilyContact?'رقم الأهل متاح لكما عند اختيار عرضه.':'حدّدا معًا من سيتواصل مع الأهل والوقت المناسب.'}/>;
 function withUpdates(content:ReactNode) {
   const receipt=signature?.requestId===requestId && <div key={signature.revision} className="cm-ink-receipt" role="status">
     <div className="cm-signature-copy">
       {signature.name && <bdi dir="auto">{signature.name}</bdi>}
       <span>تم توقيع الميثاق</span>
     </div>
     <span className="cm-signature-seal" aria-hidden="true"/>
   </div>;
   const numberOutsideDetails=!(familyAgreed && expanded) && sharedNumber;
   const updates=(receipt||numberOutsideDetails) && <>{receipt}{numberOutsideDetails}</>;
   return <>{updates && (noticeSlot?createPortal(updates,noticeSlot):updates)}{content}</>;
 }
 const nextStep=<div className="cm-agreement-next">
   <LockKeyhole size={17} aria-hidden="true"/>
   <div><h3>بعد التوقيع · التعارف الحصري</h3>
     <p>متاح لكما متى رغبتما فيه أنتما الاثنين، وهو شرط قبل التواصل مع الأهل. يختفي ملفّ كلٍّ منكما من الاكتشاف، وتتوقف الترشيحات والطلبات الجديدة، وتُغلق المحادثات والطلبات الأخرى.</p>
   </div>
 </div>;
 if(allowed&&!agreement.womanSignedAt&&!agreement.deadline && !expanded)return withUpdates(journeyLine?.());
 const extensionRequest=agreement.extension;
 const familyRequest=!familyAgreed && (mine || peer);
 const decisionLabel=extensionRequest ? 'طلب تمديد المدة' : 'طلب التواصل مع الأهل';
 const awaitingPeer=extensionRequest ? extensionRequest.actor===agreement.actor : mine;
 const deadlineHint=familyAgreed?'التواصل مع الأهل':agreement.exclusive?'تعارف حصري':
   remaining!==null && remaining>0 ? dueSoon?'باقي أقل من يوم':`باقي ${durationLabel(Math.ceil(remaining/86400000))}` : undefined;
 if(allowed)return withUpdates(<div className="cm-agreement-summary">
  {agreement.status==='accepted' && (extensionRequest || familyRequest)
    ? <button className="cm-pact-request" data-pending={!awaitingPeer||undefined} onClick={()=>setExpanded(!expanded)} aria-expanded={expanded}>
        {extensionRequest?<CalendarDays size={16}/>:<Users size={16}/>}<span>{decisionLabel}</span>
        <small>{awaitingPeer?`بانتظار ردّ ${peerAlias||peerName}`:'بانتظار ردّك'}</small><ChevronLeft size={13}/>
      </button>
    : journeyLine ? journeyLine(deadlineHint) : <button onClick={()=>setExpanded(!expanded)} aria-expanded={expanded} aria-label={`تفاصيل اتفاقكما ${date}`}><CalendarDays size={15}/><span>{deadlineHint||'ميثاق التعارف'}</span><ChevronLeft size={13}/></button>}
  {expanded&&<AgreementDetails host={noticeSlot} focusDecision={extensionRequest?'extension':familyRequest?'family':undefined} close={()=>setExpanded(false)}>
    <span className="cm-agreement-mark"><CalendarDays size={25}/></span>
    <h2>{memberAr.agreementTitle}</h2>
    {!familyAgreed && <p className="cm-agreement-deadline">{agreement.exclusive?'اتفقتما على التعارف الحصري':`مدة التعارف حتى ${date}`}</p>}
    {familyAgreed?<>{familyStatus}{sharedNumber}</>:!agreement.exclusive&&nextStep}
    <div data-pact-decision="family">{familyActions}</div>
    {shareContact}
    {agreement.status==='accepted'&&!agreement.exclusive&&<div className="cm-extension-actions" data-pact-decision="extension">
      {dueSoon&&<p>باقي أقل من يوم على نهاية المدة.</p>}
      {agreement.extension?<><p>{agreement.extension.actor===agreement.actor?'اقتراح التمديد بانتظار موافقة الطرف الآخر.':`يقترح الطرف الآخر تمديد المدة ${durationLabel(agreement.extension.days)}.`}</p>{agreement.extension.actor!==agreement.actor&&<button className="btn-secondary" disabled={busy} onClick={()=>void submit('extension_accept')}>الموافقة على التمديد</button>}</>:<button className="btn-secondary" disabled={busy} onClick={()=>void submit('extend')}>اقتراح أسبوع إضافي</button>}
      {onJourney&&<button className="btn-secondary" onClick={()=>{setExpanded(false);onJourney();}}>مراجعة التعارف الحصري</button>}
      {onEnd&&<button className="fb-text-button" onClick={()=>{setExpanded(false);onEnd();}}>{memberAr.endConnection}</button>}
    </div>}
    <small>هذا الاتفاق يخص محادثتكما. لإيقاف وصول الأهل إلى غرفة قائمة، اسحب الموافقة من جسر الأهل.</small>{error&&<p role="alert">{error}</p>}
    <HelpButton topic="journey" label="ما الذي يحدث بعد ذلك؟"/>
  </AgreementDetails>}
 </div>);
 const form = <section className="cm-agreement" data-agreement-status={agreement.status} aria-labelledby="seriousness-title">
  {expired ? <header className="cm-expiry-heading">
    <span className="cm-expiry-kicker"><CalendarDays size={15} aria-hidden="true"/>ميثاق التعارف</span>
    <h2 id="seriousness-title">اكتملت مدة التعارف</h2>
    {agreement.deadline&&<p>{agreement.days&&<>{durationLabel(agreement.days)}<span aria-hidden="true"> · </span></>}انتهت في <time dateTime={agreement.deadline} title={date}>{shortDeadlineFormat.format(new Date(agreement.deadline))}</time></p>}
  </header> : <header className="cm-agreement-hero cm-agreement-signing">
   <div><h2 id="seriousness-title">{title}</h2>
     <p className="cm-agreement-intro">{description}</p></div>
   <Sculpture scene="agreement" className="cm-agreement-sculpture"/>
  </header>}
  {expired ? <div className="cm-agreement-decisions">
   {reachedFamily && <>{familyStatus}{expanded && sharedNumber}</>}
   <div className="cm-expiry-next">
     <span className="cm-expiry-kicker">{reachedFamily?'خيار الحصرية':'الخطوة الجاية'}</span>
     <h3>التعارف الحصري</h3>
     <p>إذا وافقتوا أنتم الاثنين، يختفي ملفّ كل واحد منكم من الاكتشاف وتتوقف الترشيحات والطلبات الجديدة.</p>
     <p>تُغلق المحادثات والطلبات الأخرى، وتظهر شارة «تعارف حصري» بجانب اسميكم.</p>
     {onJourney && <button type="button" className="btn-primary" onClick={()=>{setExpanded(false);onJourney();}}>مراجعة التعارف الحصري<ChevronLeft size={17} aria-hidden="true"/></button>}
   </div>
   {shareContact}
   {onEnd && <button type="button" className="cm-expiry-link" disabled={busy} onClick={()=>{setExpanded(false);onEnd();}}><LogOut size={17} aria-hidden="true"/>إنهاء التعارف باحترام<ChevronLeft size={15} aria-hidden="true"/></button>}
   <details open={decisions?true:undefined}>
    <summary>{reachedFamily&&!mine&&!peer?'خيارات التمديد':'خيارات التمديد والتواصل العائلي'}<ChevronDown size={15} aria-hidden="true"/></summary>
    <p>التمديد يحتاج موافقتكم أنتم الاثنين.</p>
    {agreement.extension ? agreement.extension.actor===agreement.actor
     ? <p>اقتراح التمديد بانتظار الطرف الآخر.</p>
     : <button className="btn-secondary" disabled={busy} onClick={()=>void submit('extension_accept')}>الموافقة على تمديد المدة {durationLabel(agreement.extension.days)}</button>
     : <button className="btn-secondary" disabled={busy} onClick={()=>void submit('extend')}>اقتراح أسبوع إضافي</button>}
    {!reachedFamily && <div className="cm-agreement-family"><Users size={21}/><span>التواصل مع الأهل يحتاج موافقة الطرفين.</span></div>}
    {familyActions}
   </details>
  </div> : <>
   <article className="cm-pact-card" aria-label="نص الميثاق">
    <p className="cm-pact-sentence">نتعارف <b>بنيّة جادّة للزواج</b>، باحترام ووضوح وحفظ للخصوصية، لمدة <span className="cm-pact-days">{durationLabel(woman&&!proposed?days:agreement.days??days)}</span> تبدأ حين نوقّع كلانا.</p>
    {woman&&!proposed ? <div className="cm-timeline-choices" role="group" aria-label="مدة التعارف">{[7,14,30].map(n=><button key={n} type="button" aria-pressed={days===n} onClick={()=>setDays(n)} disabled={busy}><b>{daysFormat.format(n)}</b><span>{n===7?'أيام':'يومًا'}</span></button>)}</div>
     : !woman && !proposed ? <p className="cm-pact-wait">{`تختار ${peerName} المدة وتوقّع أولًا، ثم يصلك الميثاق هنا.`}</p> : null}
    <button type="button" className="cm-pact-more" onClick={()=>setReading(true)}>قراءة الميثاق كاملًا<ChevronLeft size={14} aria-hidden="true"/></button>
    {(woman ? !proposed : proposed) && <SlideToSign label={woman?'التوقيع واقتراح المدة':'التوقيع والموافقة وبدء الحديث'} hint={woman?'اسحبي للتوقيع':'اسحب للتوقيع'} busy={busy} name={myName}
      onSign={()=>void submit(woman?'propose':'accept',true)}/>}
    <div className="cm-pact-who" role="group" aria-label="حالة التوقيع">
     <span data-signed={Boolean(agreement.womanSignedAt)||undefined}><i aria-hidden="true"/><b>{womanName}</b><small className="mi-sr-only">{agreement.womanSignedAt?'تم التوقيع':'بانتظار التوقيع'}</small></span>
     <span><i aria-hidden="true"/><b>{manName}</b><small className="mi-sr-only">بانتظار التوقيع</small></span>
    </div>
   </article>
   <p className="cm-agreement-chat-status" role="status"><LockKeyhole size={15}/><span>{proposed && woman ? `بانتظار توقيع ${peerName} لبدء المحادثة` : 'تُفتح المحادثة بعد توقيع الطرفين'}</span></p>
   {reading && <PactDocument close={()=>setReading(false)} womanName={womanName} manName={manName} days={woman&&!proposed?days:agreement.days??days}
     womanSigned={Boolean(agreement.womanSignedAt)} manSigned={Boolean(agreement.manSignedAt)} next={nextStep}/>}
  </>}{error&&<p role="alert" className="form-error">{error}</p>}
 </section>;
 if (!hasHistory && !(proposed && woman)) return withUpdates(noticeSlot?createPortal(form,noticeSlot):form);
 return withUpdates(<>
  {!expanded && decisionNotice(title,proposed ? `${description} بعدها تقدرون تختارون التعارف الحصري بموافقتكم أنتم الاثنين.` : description,expired?'اختيار الخطوة التالية':proposed && woman?'مراجعة اقتراحك':'مراجعة الميثاق')}
  {expanded && <AgreementDetails host={noticeSlot} close={()=>setExpanded(false)}>{form}</AgreementDetails>}
 </>);
}

function AgreementDetails({close,children,host,focusDecision}:{close:()=>void;children:ReactNode;host?:HTMLElement|null;focusDecision?:'extension'|'family'}) {
 const ref=useRef<HTMLElement>(null);
 useEffect(()=>{
   const section=ref.current;
   if(!section)return;
   const control=focusDecision && section.querySelector<HTMLElement>(`[data-pact-decision="${focusDecision}"] button:not(:disabled)`);
   if(control){control.focus({preventScroll:true});control.scrollIntoView({block:'nearest'});}
   else {section.focus({preventScroll:true});if(host)host.scrollTop=0;}
 },[host,focusDecision]);
 const details=<section ref={ref} tabIndex={-1} className="cm-agreement-inline" dir="rtl" aria-label="تفاصيل اتفاق التعارف">
  <button className="icon-btn cm-agreement-close" aria-label="إغلاق تفاصيل الاتفاق" onClick={close}><X size={19}/></button>{children}
 </section>;
 return host?createPortal(details,host):details;
}

/** Signing is a deliberate slide across the line, not a tap. Keyboard and VoiceOver activate the knob as a button. */
function SlideToSign({label,hint,busy,name,onSign}:{label:string;hint:string;busy:boolean;name?:string;onSign:()=>void}) {
 const track=useRef<HTMLDivElement>(null),knob=useRef<HTMLButtonElement>(null);
 const drag=useRef<{start:number;max:number;id:number;moved:boolean}|null>(null),wasBusy=useRef(busy);
 const [x,setX]=useState(0),[dragging,setDragging]=useState(false),[done,setDone]=useState(false),[nudge,setNudge]=useState(0);
 useEffect(()=>{
   // A failed save returns the knob to the start; a successful one replaces this control.
   if(wasBusy.current&&!busy){setDone(false);setX(0);}
   wasBusy.current=busy;
 },[busy]);
 const max=()=>Math.max(0,(track.current?.clientWidth??0)-(knob.current?.offsetWidth??0)-8);
 function complete(){
   if(done||busy)return;
   setX(max());setDone(true);
   if(name)void document.fonts?.load("32px 'Aref Ruqaa'",name).catch(()=>{});
   onSign();
 }
 const progress=done?1:Math.min(1,x/(max()||1));
 return <div ref={track} className="cm-slide" data-done={done||undefined} data-dragging={dragging||undefined} style={{['--cm-slide-x' as string]:x+'px',['--cm-slide-p' as string]:progress}}>
  <span className="cm-slide-fill" aria-hidden="true"/>
  <span className="cm-slide-label" aria-hidden="true">{done?(busy?'جارٍ التوقيع…':'وُقّع'):<>{hint}<ChevronLeft size={15}/></>}</span>
  {done&&name&&<bdi className="cm-slide-ink" dir="auto" aria-hidden="true">{name}</bdi>}
  <button ref={knob} type="button" className="cm-slide-knob" key={nudge} data-nudge={nudge>0||undefined} aria-label={label} disabled={busy||done}
   onPointerDown={event=>{
     if(event.button!==0)return;
     event.currentTarget.setPointerCapture(event.pointerId);
     drag.current={start:event.clientX,max:max(),id:event.pointerId,moved:false};setDragging(true);
   }}
   onPointerMove={event=>{
     const d=drag.current;if(!d||d.id!==event.pointerId)return;
     // The knob starts at the reading edge and travels toward the end of the line.
     const rtl=getComputedStyle(event.currentTarget).direction==='rtl';
     const delta=rtl?d.start-event.clientX:event.clientX-d.start;
     if(Math.abs(delta)>4)d.moved=true;
     setX(Math.max(0,Math.min(d.max,delta)));
   }}
   onPointerUp={event=>{
     const d=drag.current;drag.current=null;setDragging(false);
     if(!d||d.id!==event.pointerId)return;
     const rtl=getComputedStyle(event.currentTarget).direction==='rtl';
     const delta=rtl?d.start-event.clientX:event.clientX-d.start;
     if(d.max>0&&delta>=d.max*.82)complete();else setX(0);
     if(!d.moved)setNudge(n=>n+1);
   }}
   onPointerCancel={()=>{drag.current=null;setDragging(false);setX(0);}}
   onClick={event=>{if(event.detail===0)complete();}}>
   <img src="/brand/wudayn-emblem-v2.png" width="24" height="26" alt="" draggable={false}/>
  </button>
 </div>;
}

/** The whole agreement as a document, with both signature lines. */
function PactDocument({close,womanName,manName,days,womanSigned,manSigned,next}:{close:()=>void;womanName:string;manName:string;days:number;womanSigned:boolean;manSigned:boolean;next:ReactNode}) {
 const ref=useRef<HTMLDivElement>(null);
 useEffect(()=>{
   ref.current?.focus({preventScroll:true});
   // Escape closes only the document, not the conversation behind it.
   const key=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.stopPropagation();event.preventDefault();close();}};
   window.addEventListener('keydown',key,true);return ()=>window.removeEventListener('keydown',key,true);
 },[close]);
 return createPortal(<div className="cm-pact-doc-layer" dir="rtl" onClick={event=>{if(event.target===event.currentTarget)close();}}>
  <div ref={ref} className="cm-pact-doc" role="dialog" aria-modal="true" aria-labelledby="pact-doc-title" tabIndex={-1}>
   <button type="button" className="icon-btn cm-pact-doc-close" aria-label="إغلاق الميثاق" onClick={close}><X size={19}/></button>
   <div className="cm-pact-paper"><div className="cm-pact-rule">
    <img className="cm-pact-emblem" src="/brand/wudayn-emblem-v2.png" width="34" height="37" alt=""/>
    <h2 id="pact-doc-title">ميثاق التعارف</h2>
    <p className="cm-pact-between">بين <bdi>{womanName}</bdi> و<bdi>{manName}</bdi></p>
    <ol className="cm-pact-articles">
     <li><span>أولًا</span><p>نتعارف بنيّة جادّة، هدفها الزواج.</p></li>
     <li><span>ثانيًا</span><p>نلتزم بالاحترام والوضوح، ونحفظ خصوصية ما بيننا.</p></li>
     <li><span>ثالثًا</span><p>مدة تعارفنا <b>{durationLabel(days)}</b>، تبدأ بتوقيعنا، ويمكن تمديدها بموافقتنا معًا.</p></li>
     <li><span>رابعًا</span><p>لكلٍّ منا أن يُنهي التعارف في أي وقت، برسالة ختام كريمة.</p></li>
    </ol>
    <div className="cm-pact-sigs">
     <div data-signed={womanSigned||undefined}>{womanSigned?<bdi className="cm-pact-ink">{womanName}</bdi>:<span>بانتظار التوقيع</span>}<i/><small>{womanName}</small></div>
     <div data-signed={manSigned||undefined}>{manSigned?<bdi className="cm-pact-ink">{manName}</bdi>:<span>بانتظار التوقيع</span>}<i/><small>{manName}</small></div>
    </div>
   </div></div>
   {next}
  </div>
 </div>,document.body);
}
