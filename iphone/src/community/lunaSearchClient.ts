import {Capacitor} from '@capacitor/core';
import {cloud, cloudConnection} from '../cloud';
import {marriageProjectUrl} from '../deployment';
import type {Filters, PublicPerson} from './data';

export type LunaPerson = Pick<PublicPerson, 'id' | 'alias' | 'portrait' | 'publicAvatar' | 'familyManager' | 'isDemo' | 'demoPhoto' | 'recommendationKind'> & {
  matchReasons?: string[];
  matchKind?: 'match' | 'eligible';
  /** Age and city as the directory shows them. */
  facts?: string;
  /** Compatibility percentage, when the viewer may see it. */
  fitPercent?: number;
};
export type LunaResults = {
  options: Filters & {luna:unknown[];lunaFields:Record<string,unknown>};
  people: LunaPerson[];
  nextOffset?: number|null;
  unsupported?: string[];
};
const unavailable = 'تعذّر البحث مع لونا الآن. جرّب مرة ثانية.';

export async function searchWithLuna(userId:string, query:string, filters:Filters, previous?:string):Promise<LunaResults> {
  const session=(await cloud?.auth.getSession())?.data.session;
  if(!session || session.user.id!==userId) throw Error('سجّل الدخول مجددًا.');
  const native=Capacitor.isNativePlatform();
  if(native && cloudConnection.url!==marriageProjectUrl) throw Error('البحث غير مهيأ لهذه النسخة.');
  const endpoint=native?'https://nisfayn-preview.vercel.app/api/luna-search':'/api/luna-search';
  const params=new URLSearchParams({behavior:'1'});
  if(filters.mode==='recommended')params.set('closeRecommendations','1');
  let response: Response;
  try {
    response=await fetch(endpoint+'?'+params,{
      method:'POST',headers:{'Content-Type':'application/json',Accept:'application/vnd.wudayn.search-cards+json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({query,filters,...(previous&&{previous})}),signal:AbortSignal.timeout(55000),
    });
  } catch (error) {
    const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    throw Error(timedOut ? 'تأخّر البحث مع لونا. جرّب مرة ثانية.' : unavailable);
  }
  const result=await response.json().catch(()=>null);
  if(!response.ok) {
    const message = result?.error;
    throw Error(typeof message === 'string' && /\p{Script=Arabic}/u.test(message) ? message : unavailable);
  }
  if(!Array.isArray(result?.people) || !Array.isArray(result?.options?.luna) || !result.options.lunaFields) throw Error(unavailable);
  return result;
}
