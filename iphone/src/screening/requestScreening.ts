import {Capacitor} from '@capacitor/core';
import {cloud, cloudConnection} from '../cloud';
import {marriageProjectUrl} from '../deployment';

/** After a new application is sent, ask the app's server to rate the waiting Luna interviews for
 * staff. Fire-and-forget: the member never waits on it and never sees the result; a failure only
 * leaves the interview for the next submission (three attempts at most). */
export async function requestRegistrationScreening(): Promise<void> {
  try {
    const session=(await cloud?.auth.getSession())?.data.session;
    if(!session) return;
    const native=Capacitor.isNativePlatform();
    if(native && cloudConnection.url!==marriageProjectUrl) return;
    const endpoint=native?'https://nisfayn-preview.vercel.app/api/registration-screening':'/api/registration-screening';
    await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`},keepalive:true,signal:AbortSignal.timeout(60_000)});
  } catch { /* staff screening never affects the member */ }
}
