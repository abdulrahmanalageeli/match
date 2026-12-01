import {useEffect,useRef,useState} from 'react';
import {Check,ChevronLeft,X} from '../BrandIcons';
import type {MembershipPlan} from '../membershipPricing';
import {useMembershipAccess} from './access';
import {MembershipReceipt} from './MembershipReceipt';
import type {MembershipReceiptData} from '../types';
import {MembershipMark} from './MemberBadge';
import {Gift} from 'lucide-react';

/** One route to the existing subscription screen, driven by current entitlements. */
export function MembershipEntry(){
 const {tier,premium,upgrade,gift,giftAttention=0}=useMembershipAccess();
 const current=tier??(premium?'premium':'free');
 const serious=current==='seriousness';
 return <><button type="button" className="wd-membership-entry" data-tier={current} onClick={()=>upgrade(current==='premium'?'seriousness':undefined)}
  aria-label={`${serious?'وسام الجدية':current==='premium'?'عضويتك المميزة':'عضويتك المجانية'} · ${serious?'إدارة العضوية':'اكتشاف الاشتراكات وترقية العضوية'}`}>
   <span className="wd-entry-sheen" aria-hidden="true"/>
   <span className="wd-entry-insignia"><MembershipMark serious={serious}/></span>
  <span className="wd-entry-copy"><strong><span className="wd-tier-prefix">{current==='free'?'بادِر بطلب التعارف ':'العضوية '}</span>{serious?'وسام الجدية':current==='premium'?'المميزة':'جرّب المميزة'}</strong></span>
  <ChevronLeft size={13}/>
 </button>{gift&&<button type="button" className="wd-directory-gift" onClick={()=>gift()}
  aria-label={giftAttention ? `هدايا العضوية · ${giftAttention.toLocaleString('ar-SA')} بانتظارك` : 'إهداء عضوية'}>
  <span className="wd-gift-glyph"><Gift size={17} strokeWidth={1.6} aria-hidden="true"/>{giftAttention>0&&<i aria-hidden="true"/>}</span>
  <span className="wd-gift-label">إهداء</span>
 </button>}</>;
}

type Tier = 'free' | MembershipPlan;
const tierChanges:Record<Tier,[string,string]> = {
 free:['عضويتك الآن مجانية','يمكنك متابعة الاستكشاف وقبول طلبات التعارف.'],
 premium:['تفعّلت عضويتك المميزة','يمكنك الآن قراءة تفاصيل التوافق والمبادرة بطلب تعارف.'],
 seriousness:['تفعّل وسام الجدية','يمكنك الآن البحث مع لونا وطلب تحليل التوافق المعمّق.'],
};

export function MembershipChangeNotice({tier,receipt,ack}:{tier:Tier;receipt?:MembershipReceiptData|null;ack?:(id:string)=>void}) {
 const lastTier=useRef(tier);
 const [change,setChange]=useState<{from:Tier;to:Tier}|null>(null);
 useEffect(()=>{
   if(lastTier.current!==tier){
     setChange(receipt?null:{from:lastTier.current,to:tier});
     lastTier.current=tier;
   }
 },[tier,receipt]);
 if(receipt)return <MembershipReceipt key={receipt.id} receipt={receipt} close={()=>{setChange(null);ack?.(receipt.id);}}/>;
 if(!change)return null;
 const {from,to}=change;
 const [title,detail]=from==='seriousness'&&to==='premium'
   ? ['عضويتك الآن المميزة','تبقى لك قراءة التوافق وبدء تعارفين في الوقت نفسه.']
   : tierChanges[to];
 return <aside className="feedback wd-tier-change" data-tier={to}>
   {to==='free'?<Check aria-hidden="true" size={22}/>:<MembershipMark serious={to==='seriousness'}/>}
   <div role="status"><strong>{title}</strong><span>{detail}</span></div>
   <button type="button" aria-label="إغلاق إشعار العضوية" onClick={()=>setChange(null)}><X size={17}/></button>
 </aside>;
}
