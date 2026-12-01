import {useId,useRef} from 'react';
import {ArrowLeft,X} from './BrandIcons';
import './whyWudayn.css';

export function WhyWudayn({label='ما الذي يختلف في وُدَين؟',compact=false}:{label?:string;compact?:boolean}) {
 const dialog=useRef<HTMLDialogElement>(null),id=useId();
 return <>
  {compact
    ? <button type="button" className="wd-why-link wd-why-icon" onClick={()=>dialog.current?.showModal()} aria-haspopup="dialog" aria-label={label} title={label}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.85.85c0 1.65-2.45 2.3-2.45 3.6"/><path d="M12 17h.01" strokeWidth="2.2"/></svg></button>
    : <button type="button" className="wd-why-link" onClick={()=>dialog.current?.showModal()} aria-haspopup="dialog">{label}<ArrowLeft size={14}/></button>}
  <dialog ref={dialog} className="wd-why-dialog" dir="rtl" aria-labelledby={id} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close();}}>
   <div className="wd-why-content">
    <header><span>منهج وُدَين</span><button type="button" className="f-icon" autoFocus aria-label="إغلاق" onClick={()=>dialog.current?.close()}><X size={20}/></button></header>
    <h2 id={id}>كيف نقرأ التوافق بينكم؟</h2>
    <ol>
     <li><span>٠١</span><div><h3>كلامك بإقرارك</h3><p>تقترح لونا إجابات من وصفك لنفسك ولشريكك. تقدر تعدّل اقتراحاتها قبل اعتمادها.</p></div></li>
     <li><span>٠٢</span><div><h3>التوافق من الجهتين</h3><p>نقارن رغبات كل طرف بإجابات الثاني عن أمور مثل العمل والأطفال والمصاريف. وللطباع قراءة مستقلة توضّح وين تتشابهون ووين تختلفون.</p></div></li>
     <li><span>٠٣</span><div><h3>من النسبة إلى الحديث</h3><p>تفاصيل التوافق تفتح لكم مواضيع للنقاش. وفي مواقف «بيننا» تقدرون تشوفون كيف يتعامل كل طرف مع موقف من الحياة اليومية.</p></div></li>
    </ol>
    <details><summary>خبرة واقعية وراء التطوير · اطّلع على الدليل</summary>
     <div className="wd-why-stats"><div><strong>١٠٦</strong><span>مشاركين في دراسة داخلية</span></div><div><strong>١٬٩٦٦</strong><span>تقييمًا لاختيارات المشاركين</span></div></div>
     <p>استفدنا من اختيارات المشاركين في فعاليات BlindMatch ٢٦–٢٨ في سبتمبر ٢٠٢٦ لتطوير وُدَين. الأرقام تخصّ تلك اللقاءات.</p>
     <p>النسبة توضّح التقارب في الإجابات، ولا تتنبأ بنجاح الزواج.</p>
    </details>
    <button type="button" className="f-primary" onClick={()=>dialog.current?.close()}>واضح، لنكمل</button>
   </div>
  </dialog>
 </>;
}
