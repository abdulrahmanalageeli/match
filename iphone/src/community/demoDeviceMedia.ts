import { Capacitor, registerPlugin } from '@capacitor/core';
import personas from './demoPersonas.json' with { type: 'json' };
import type { LocalObservation } from './demoChatMedia';

const native = registerPlugin<{
  inspectPhoto(options:{data:string}):Promise<LocalObservation>;
  transcribe(options:{data:string}):Promise<LocalObservation>;
  speak(options:{text:string;female:boolean}):Promise<{data?:string;duration?:number}>;
}>('WudaynDemoMedia');
const available = () => Capacitor.getPlatform()==='ios' && Capacitor.isPluginAvailable('WudaynDemoMedia');
const readBase64 = (blob:Blob) => new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();
  reader.onerror=()=>reject(Error('media'));
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);
  reader.readAsDataURL(blob);
});

export async function observeDemoAttachment(file:Blob, kind:'photo'|'audio'): Promise<LocalObservation | undefined> {
  if (file.size>8*1024*1024 || !file.size) return;
  if (available()) {
    const data=await readBase64(file);
    return kind==='audio' ? native.transcribe({data}) : native.inspectPhoto({data});
  }
  if (kind!=='photo' || typeof createImageBitmap==='undefined') return;
  const bitmap=await createImageBitmap(file,{resizeWidth:32,resizeHeight:32});
  try {
    const canvas=document.createElement('canvas');canvas.width=32;canvas.height=32;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if (!ctx) return;
    ctx.drawImage(bitmap,0,0);
    const {data}=ctx.getImageData(0,0,32,32);
    let neutral=0, dark=0, light=0;
    for (let i=0;i<data.length;i+=4) {
      const rgb=[data[i],data[i+1],data[i+2]];
      if (Math.max(...rgb)-Math.min(...rgb)<5) neutral++;
      if (data[i]<80) dark++;
      if (data[i]>175) light++;
    }
    return {monochrome:neutral>1000 && dark>50 && light>50};
  } finally { bitmap.close(); }
}

export async function speakDemoReply(id:string,text:string) {
  if (!available()) return;
  const person=personas.find(p=>p.id===id);
  if (!person || !text.trim() || text.length>450) return;
  const female=person.familyManager ? ['والدتها','والدته','أخته'].includes(person.familyManager) : person.gender==='woman';
  const result=await native.speak({text,female});
  if (!result.data || !result.duration || result.duration>65) return;
  const bytes=Uint8Array.from(atob(result.data),ch=>ch.charCodeAt(0));
  return {file:new Blob([bytes],{type:'audio/wav'}),duration:result.duration};
}
