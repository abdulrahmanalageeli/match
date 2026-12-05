import { useEffect,useRef,useState } from 'react';
import { createRoot } from 'react-dom/client';
import { X } from '../BrandIcons';
import { registrationDeviceId,type SignupVerification } from './registrationDevice';
import { latinPhoneDigits } from '../community/familyPhone';
import { useResendCountdown } from './useResendCountdown';
import './signup-sms.css';

export function normalizeSignupPhone(value:string){
 const digits=latinPhoneDigits(value).replace(/[\s()-]/g,'');
 const phone=digits.startsWith('05')?'+966'+digits.slice(1):digits.startsWith('5')?'+966'+digits:digits.startsWith('00966')?'+'+digits.slice(2):digits.startsWith('966')?'+'+digits:digits;
 if(!/^\+9665\d{8}$/.test(phone))throw Error('اكتب رقم جوال سعودي، مثل 05XXXXXXXX.');return phone;
}
async function api(body:Record<string,unknown>){
 let response:Response;
 try{response=await fetch('https://nisfayn-admin.vercel.app/api/signup-sms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(30000)});}
 catch{throw Error('تعذّر الاتصال بخدمة الرسائل. حاول مجددًا.');}
 const value=await response.json().catch(()=>({}));
 if(!response.ok)throw Error(value.error==='wrong_code'?'رمز التحقق غير صحيح. تأكد من الرمز في الرسالة وجرّب مرة ثانية.':value.error==='rate_limited'?'طلبت الرمز أكثر من مرة. انتظر شوي قبل ما تطلب رمزًا جديدًا.':value.error==='phone_in_use'?'هذا الرقم مسجّل في حساب قائم. لكل شخص حساب واحد في وُدَين؛ سجّل الدخول بحسابك أو تواصل مع الدعم إذا تغيّر رقمك.':value.error==='expired'?'انتهت صلاحية الرمز أو وصلت للحد المسموح من المحاولات. اطلب رمزًا جديدًا.':'تعذّر إرسال أو تأكيد الرمز حاليًا. حاول لاحقًا.');
 return value;
}
function SmsDialog({email,deviceId,done,correction=false}:{email:string;deviceId:string;correction?:boolean;done:(result:SignupVerification|null)=>void}){
 const dialog=useRef<HTMLDialogElement>(null),alive=useRef(true),phoneInput=useRef<HTMLInputElement>(null),codeInput=useRef<HTMLInputElement>(null);
 const [phone,setPhone]=useState(''),[code,setCode]=useState(''),[proof,setProof]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[duplicate,setDuplicate]=useState(false),[deadline,setDeadline]=useState(0);
 const cooldown=useResendCountdown(deadline);
 useEffect(()=>{alive.current=true;dialog.current?.showModal();return()=>{alive.current=false;};},[]);
 useEffect(()=>{const frame=requestAnimationFrame(()=>{(proof?codeInput:phoneInput).current?.focus({preventScroll:true});});return()=>cancelAnimationFrame(frame);},[proof]);
 async function send(){
  if(busy||Date.now()<deadline)return;setError('');setBusy(true);
  try{const normalized=normalizeSignupPhone(phone);const value=await api({action:'send',email,phone:normalized,deviceId,consent:true,consentVersion:'signup-sms-device-v1'});if(!alive.current)return;setPhone(normalized);setProof(value.proof);setDuplicate(value.duplicateDevice===true);setDeadline(Date.now()+60_000);setCode('');}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:'تعذّر إرسال الرمز.');}
  finally{if(alive.current)setBusy(false);}
 }
 async function verify(){
  if(busy)return;setBusy(true);setError('');
  try{const value=await api({action:'verify',proof,deviceId,otp:code});if(value.verified!==true)throw Error('لم يكتمل التحقق.');if(alive.current)done({phoneProof:proof,deviceId});}
  catch(e){if(alive.current)setError(e instanceof Error?e.message:'تعذّر تأكيد الرمز.');}
  finally{if(alive.current)setBusy(false);}
 }
 return <dialog ref={dialog} className="nf-sms-dialog" dir="rtl" aria-labelledby="signup-sms-title" aria-describedby="signup-sms-description" onCancel={e=>{e.preventDefault();if(!busy)done(null);}}>
  <button type="button" className="nf-sms-close" aria-label="إلغاء تأكيد الجوال" disabled={busy} onClick={()=>done(null)}><X size={20}/></button>
  <h2 id="signup-sms-title">{proof?'أدخل رمز التحقق':'تأكيد رقم الجوال'}</h2>
  <p id="signup-sms-description">{proof?<>أرسلنا الرمز إلى <bdi dir="ltr">{phone}</bdi>.</>:'رقم جوالك ما يظهر للأعضاء.'}</p>
  {duplicate&&<div className="nf-sms-duplicate" role="status"><strong>سبق التسجيل من هذا الجهاز</strong><span>لكل شخص حساب واحد. إذا كان لك حساب سابق فسجّل الدخول به؛ الحساب الجديد من هذا الجهاز يُراجع قبل قبوله.</span></div>}
  <form onSubmit={e=>{e.preventDefault();void(proof?verify():send());}}>
   {!proof && <label>رقم الجوال<input ref={phoneInput} type="tel" dir="ltr" inputMode="tel" autoComplete="tel" enterKeyHint="next" placeholder="05XXXXXXXX" required value={phone} disabled={busy} aria-describedby={error ? 'signup-sms-error' : undefined} onChange={e=>{setPhone(e.target.value);setError('');}}/></label>}
   {proof&&<label>رمز التحقق<input ref={codeInput} className="nf-sms-code" inputMode="numeric" autoComplete="one-time-code" enterKeyHint="done" dir="ltr" value={code} maxLength={8} minLength={4} required disabled={busy} aria-describedby={error ? 'signup-sms-error' : undefined} onChange={e=>{setCode(latinPhoneDigits(e.target.value).replace(/\D/g,''));setError('');}}/></label>}
   {error&&<p id="signup-sms-error" role="alert" className="form-error">{error}</p>}
   <button className="f-primary" disabled={busy||(!proof&&cooldown>0)}>{busy?'لحظات…':!proof&&cooldown>0?`إعادة الإرسال بعد ${cooldown} ث`:proof?(correction?'تأكيد الرقم الجديد':'تأكيد وإنشاء حسابي'):'إرسال رمز التحقق'}</button>
  </form>
  {proof&&<div className="nf-sms-links"><button type="button" aria-live="polite" disabled={busy||cooldown>0} onClick={()=>void send()}>{cooldown>0?`إعادة الإرسال بعد ${cooldown} ث`:'إرسال رمز جديد'}</button><button type="button" disabled={busy} onClick={()=>{setProof('');setCode('');setError('');}}>تعديل الرقم</button></div>}
 </dialog>;
}
export async function confirmSignupSms(email:string,correction=false):Promise<SignupVerification|null>{
 const deviceId=await registrationDeviceId();
 return new Promise(resolve=>{const host=document.createElement('div');document.body.appendChild(host);const root=createRoot(host),previous=document.activeElement as HTMLElement|null;
  root.render(<SmsDialog correction={correction} email={email} deviceId={deviceId} done={result=>{root.unmount();host.remove();previous?.focus();resolve(result);}}/>);
 });
}
