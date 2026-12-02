import { useLayoutEffect, useRef } from 'react';
import { Check, ChevronDown, LockKeyhole, ShieldCheck, Sparkles } from "../BrandIcons";
import type { SignupConsents } from './consent';
import './consent.css';
type Key=Exclude<keyof SignupConsents,'version'>;
const copy:Record<Key,{title:string;detail:string}>={
  adult:{title:'عمري ١٨ عامًا فأكثر',detail:'وأتعهد بصحة معلوماتي، وبأنني أستخدم الحساب لنفسي ولغرض تعارف جاد بقصد الزواج.'},
  terms:{title:'أوافق على شروط الاستخدام',detail:'وألتزم بالتعامل الجاد والمحترم، واحترام الخصوصية، وعدم انتحال شخصية أو إساءة استخدام الصور.'},
  privacy:{title:'اطّلعت على إشعار الخصوصية',detail:'وأفهم البيانات المستخدمة، وما يظهر للأعضاء، وحقوقي وطرق التواصل بشأنها.'},
  sensitiveProfile:{title:'أوافق على معالجة التفاصيل الحساسة · اختياري',detail:'أوافق صراحةً على معالجة ما أختاره من الخلفية القبلية ودرجة البشرة والمذهب والممارسة الدينية، واستخدام تفضيلاتي لخلفية الشريك ودرجة بشرته ومظهره في التوافق. لا نقيّم الالتزام الديني ولا نستنتج هذه التفاصيل. عرض تفاصيل ملفي للأعضاء يحتاج إلى موافقتي المنفصلة أدناه.'},
  sensitivePublication:{title:'أوافق على عرض التفاصيل الحساسة · اختياري',detail:'أوافق صراحةً على عرض ما أدخلته من الخلفية القبلية واسم القبيلة ودرجة البشرة والمذهب والممارسة الدينية، والصورة الرمزية التي تعكس درجة البشرة، للأعضاء المؤهلين. يمكنني إيقاف العرض مع إبقاء البيانات خاصة لأغراض المعالجة والتوافق.'},
  assessment:{title:'أوافق على تحليل إجاباتي للتوافق',detail:'تُقارن إجابات التفضيلات والشخصية ومواقف «بيننا» آليًا لعرض مؤشرات ومواضيع للنقاش. لا تتنبأ المؤشرات بنجاح الزواج، وتبقى الإجابات الفردية ومتطلبات الشريك خاصة. قصتك لا تدخل في الحساب، ولا تظهر في ملفك إلا باختيارك.'},
  photo:{title:'أوافق على عرض صورة ملفي · اختياري',detail:'تظهر النسخة بدرجة التمويه المختارة للأعضاء المؤهلين. إذا اخترت الإزالة التلقائية، تُحفظ نسخة واضحة خاصة وتُعرض للطرف المؤهل عند الموعد الذي حددته فقط. التمويه لا يضمن إخفاء الهوية. يمكنني تعطيل الكشف أو إزالة الصورة أو استبدالها بصورة رمزية.'},
};
/** A relative registering for a family member confirms their own age and that person's knowledge, not «أستخدم الحساب لنفسي». */
const familyAdultDetail='وأتعهد بصحة المعلومات، وبأنني أسجّل عن قريبي البالغ بعلمه وموافقته، ولغرض تعارف جاد بقصد الزواج.';
export function ConsentChoice({kind,checked,change,required=false,family=false}:{kind:Key;checked:boolean;change:(value:boolean)=>void;required?:boolean;family?:boolean}){
 return <label className="nf-consent-choice"><input type="checkbox" checked={checked} aria-required={required||undefined} onChange={e=>change(e.target.checked)}/><span><strong>{required&&kind==='assessment'?'أوافق على جلسة التوافق':required?copy[kind].title.replace(' · اختياري',''):copy[kind].title}</strong><small>{required&&kind==='assessment'?'تُعالَج رسائلك الخاصة إلى لونا عبر OpenAI لاقتراح إجابات للتوافق. راجع كل اقتراح واختر ما يمثّلك قبل اعتماده.':family&&kind==='adult'?familyAdultDetail:copy[kind].detail}</small></span></label>;
}
export function ConsentGate({kind,checked,change,compact=false,required=false}:{kind:'sensitiveProfile'|'assessment';checked:boolean;change:(v:boolean)=>void;compact?:boolean;required?:boolean}){
 const summary=useRef<HTMLElement>(null),gate=useRef<HTMLElement>(null),restoreFocus=useRef(false);
 function choose(value:boolean){restoreFocus.current=compact;change(value);}
 useLayoutEffect(()=>{
  if(!restoreFocus.current)return;
  restoreFocus.current=false;
  if(compact)(checked?summary.current:gate.current?.querySelector<HTMLInputElement>('input[type="checkbox"]'))?.focus({preventScroll:true});
 },[checked,compact]);
 if(compact&&checked&&required&&kind==='assessment')return <section className="nf-consent-manage nf-consent-required-receipt"><div><Check size={15} aria-hidden="true"/><span>تحليل التوافق مفعّل</span></div></section>;
 if(compact&&checked)return <details className="nf-consent-manage"><summary ref={summary}><Check size={15} aria-hidden="true"/><span>{kind==='assessment'?'تحليل التوافق مفعّل':'معالجة التفاصيل الحساسة مفعّلة'}<small>إدارة موافقتي</small></span><ChevronDown size={15} aria-hidden="true"/></summary><ConsentChoice kind={kind} checked={checked} change={choose} required={required}/></details>;
 const showHeading = !(compact && required && kind==='sensitiveProfile');
 return <section ref={gate} className="nf-consent-gate">
  {showHeading&&<div><LockKeyhole size={18}/><span>{required?(kind==='assessment'?'قبل أن نبدأ الحوار':'قبل إضافة التفاصيل'):'القرار لك، قبل الإجابة'}</span></div>}
  <ConsentChoice kind={kind} checked={checked} change={choose} required={required}/>
  {!checked&&<p>{required?(kind==='assessment'?'الموافقة مطلوبة لإكمال التسجيل.':'الموافقة مطلوبة لإكمال التسجيل.'):'تقدر تضيفها لاحقًا من الإعدادات.'}</p>}
 </section>;
}
export function SignupConsentReview({value,change,onPrivacy,requiredAssessment=false,requiredSensitive=false,optionalPublication=false,recorded=false,family=false}:{family?:boolean;value:SignupConsents;change:(kind:Key,v:boolean)=>void;onPrivacy:()=>void;preview?:boolean;requiredAssessment?:boolean;requiredSensitive?:boolean;optionalPublication?:boolean;recorded?:boolean}){
 const accepted=recorded;
 return <section className="nf-consent-review" data-field="consent" tabIndex={-1}>
  {accepted ? <p className="nf-consent-receipt"><ShieldCheck size={18}/> الموافقات مكتملة</p> : <><header><ShieldCheck size={20}/><div><h2>قبل إرسال الملف</h2></div></header>{(['adult','terms','privacy'] as const).map(kind=><ConsentChoice key={kind} kind={kind} family={family} checked={value[kind]} change={v=>change(kind,v)}/>)}</>}
  {requiredAssessment&&<div className={`nf-consent-required-receipt nf-consent-required-receipt--review${value.assessment?' is-accepted':''}`} role="status"><div><Sparkles size={17} aria-hidden="true"/><span><strong>تحليل التوافق جزء من طلب العضوية</strong><small>{value.assessment?'اعتمدت إجاباتك.':'أكمل جلسة التوافق واعتمد إجاباتك لتتمكّن من إرسال الملف.'}</small></span></div>{value.assessment&&<Check size={17} aria-label="تمت الموافقة"/>}</div>}
  <button type="button" className="nf-intake-policy" onClick={onPrivacy}>الشروط وإشعار الخصوصية</button>
  <details><summary>إدارة أذونات الخصوصية</summary><ConsentChoice kind="sensitiveProfile" required={requiredSensitive} checked={value.sensitiveProfile} change={v=>change('sensitiveProfile',v)}/>{value.sensitiveProfile&&<ConsentChoice kind="sensitivePublication" required={requiredSensitive && !optionalPublication} checked={value.sensitivePublication} change={v=>change('sensitivePublication',v)}/>}{requiredAssessment ? <p>تحليل التوافق مفعّل لإعداد ملفك. يمكنك إدارة بياناتك وأذوناتك من الإعدادات.</p> : <ConsentChoice kind="assessment" checked={value.assessment} change={v=>change('assessment',v)}/>}<p>إذا أوقفت العرض، تختفي التفاصيل الحساسة عن الأعضاء وتبقى محفوظة. وإذا ألغيت موافقتك على المعالجة، تُحذف هذه التفاصيل من ملفك عند الحفظ. تقدر تعدّل صورتك من قسم «صورتك».</p></details>
 </section>;
}
