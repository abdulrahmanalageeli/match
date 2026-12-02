import { useContext, useId, type ReactNode } from 'react';
import { Check, MessageCircle, Send } from '../BrandIcons';
import { AskInChat } from './chatBridge';
import { feedback } from '../feedback/haptics';
import type { DeepSnapshot } from './deepCompatibilityModel';

type Kind = DeepSnapshot['findings'][number]['kind'];

/* An illustrated scene for each reading: two lights, one for each of you, and what passes between them.
   Purely decorative; it never encodes a score. Motion is CSS-only and switched off for reduced motion. */
export function CoupleScene({ kind, ownLabel, peerName }: { kind: Kind; ownLabel: string; peerName: string }) {
  const id = useId().replace(/:/g, '');
  const apart = kind === 'incompatibility' ? 74 : kind === 'strength' ? 34 : 54;
  const own = 170 + apart, peer = 170 - apart; // RTL: you on the right
  return <div className="dx-scene" data-kind={kind} aria-hidden="true">
    <svg viewBox="0 0 340 150" fill="none">
      <defs>
        <radialGradient id={`${id}-own`} cx="40%" cy="35%" r="70%"><stop stopColor="#ffe9f1"/><stop offset=".45" stopColor="#e39ab4"/><stop offset="1" stopColor="#a8456b"/></radialGradient>
        <radialGradient id={`${id}-peer`} cx="40%" cy="35%" r="70%"><stop stopColor="#ffffff"/><stop offset=".5" stopColor="#f3d6e0"/><stop offset="1" stopColor="#c48aa0"/></radialGradient>
        <radialGradient id={`${id}-halo`}><stop stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
        <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
      </defs>
      {/* far field: faint stars */}
      <g className="dx-stars">{[[30,26],[62,112],[96,40],[250,30],[292,104],[318,58],[140,18],[22,78],[276,14]].map(([x,y],i)=>
        <circle key={i} cx={x} cy={y} r={i%3?1:1.5} fill="#fff" style={{animationDelay:`${i*.37}s`}}/>)}</g>
      {/* what passes between you */}
      {kind === 'strength' && <g className="dx-merge">
        <circle cx="170" cy="92" r="50" fill={`url(#${id}-halo)`}/>
        {[0,1,2,3,4].map(i=><circle key={i} className="dx-rise" cx={150+i*10} cy="104" r={i%2?1.6:2.2} fill="#ffd9e6" style={{animationDelay:`${i*.55}s`}}/>)}
      </g>}
      {kind === 'manageable' && <g className="dx-talk">
        <path className="dx-bubble dx-bubble-own" d={`M${own-6} 36h34a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10h-18l-9 8v-8h-7a10 10 0 0 1-10-10V46a10 10 0 0 1 10-10Z`} fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.5)" strokeWidth="1.2"/>
        <path className="dx-bubble dx-bubble-peer" d={`M${peer-38} 36h34a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10h-7v8l-9-8h-18a10 10 0 0 1-10-10V46a10 10 0 0 1 10-10Z`} fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.5)" strokeWidth="1.2"/>
        {[0,1,2].map(i=><circle key={'o'+i} className="dx-dot" cx={own+5+i*8} cy="52" r="2" fill="#fff" style={{animationDelay:`${i*.18}s`}}/>)}
        {[0,1,2].map(i=><circle key={'p'+i} className="dx-dot dx-dot-late" cx={peer-27+i*8} cy="52" r="2" fill="#fff" style={{animationDelay:`${1.4+i*.18}s`}}/>)}
      </g>}
      {kind === 'incompatibility' && <g className="dx-gap">
        <path d={`M${peer+20} 96H${own-20}`} stroke="rgba(255,255,255,.45)" strokeWidth="1.6" strokeDasharray="3 7" strokeLinecap="round"/>
        <circle className="dx-gap-pulse" cx="170" cy="96" r="5" fill="none" stroke="#fff" strokeWidth="1.4"/>
      </g>}
      {kind === 'uncertain' && <g className="dx-constellation">
        <path d={`M${peer} 96 L150 62 L184 74 L196 44 L${own} 96`} stroke="rgba(255,255,255,.4)" strokeWidth="1" strokeDasharray="2 5"/>
        {[[150,62],[184,74],[196,44]].map(([x,y],i)=><circle key={i} className="dx-twinkle" cx={x} cy={y} r="3" fill="#fff" style={{animationDelay:`${i*.6}s`}}/>)}
      </g>}
      {/* a thread of light between you, except when a clear decision separates you */}
      {kind !== 'incompatibility' && <path className="dx-thread" d={`M${peer} 96 C${peer+30} ${kind==='strength'?60:70} ${own-30} ${kind==='strength'?60:70} ${own} 96`} stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" strokeLinecap="round" pathLength="100"/>}
      <g className="dx-orb dx-orb-peer"><circle cx={peer} cy="96" r="26" fill="#fff" opacity=".22" filter={`url(#${id}-soft)`}/><circle cx={peer} cy="96" r="17" fill={`url(#${id}-peer)`}/></g>
      <g className="dx-orb dx-orb-own"><circle cx={own} cy="96" r="26" fill="#ffb7cf" opacity=".3" filter={`url(#${id}-soft)`}/><circle cx={own} cy="96" r="17" fill={`url(#${id}-own)`}/></g>
    </svg>
    <span className="dx-name dx-name-own" style={{left:`${own/340*100}%`}}>{ownLabel}</span>
    <span className="dx-name dx-name-peer" style={{left:`${peer/340*100}%`}}>{peerName}</span>
  </div>;
}

/* Party letters in the reading («أ»، «ب»، «الطرف أ») become the names of the two of you. */
export function NamedText({ text, ownSide, peerName, ownName }: { text: string; ownSide: 'أ' | 'ب'; peerName: string; ownName?: string }): ReactNode {
  const parts = text.split(/((?:الطرف\s)?(?<![ء-ي])[أب](?![ء-يً-ْ]))/);
  return parts.map((part, i) => {
    const letter = part.replace('الطرف', '').trim();
    if (i % 2 === 0 || (letter !== 'أ' && letter !== 'ب')) return part;
    const mine = letter === ownSide;
    return <b key={i} className="dx-person" data-side={mine ? 'own' : 'peer'}>{mine ? ownName ?? 'أنت' : peerName}</b>;
  });
}
/** The same substitution as plain text, for a question placed in the conversation. */
export function namedPlain(text: string, ownSide: 'أ' | 'ب', peerName: string, ownName?: string) {
  return text.replace(/(?:الطرف\s)?(?<![ء-ي])([أب])(?![ء-يً-ْ])/g, (_match, letter: string) => letter === ownSide ? ownName ?? 'أنا' : peerName);
}

/* The closing question: ask it in the conversation, and tick it off once you have talked about it. */
export function PromptCard({ children, label = 'سؤال بينكما', question, done, peerDone, onDone }: { children: ReactNode; label?: string; question: string; done: boolean; peerDone?: string; onDone(next: boolean): void }) {
  const ask = useContext(AskInChat);
  return <div className="wd-deep-discussion-prompt dx-prompt" data-done={done || undefined}>
    <span className="wd-deep-prompt-icon" aria-hidden="true"><MessageCircle size={16}/></span>
    <span className="dx-prompt-copy"><small>{label}</small>{children}{peerDone && <em className="dx-prompt-peer"><Check size={12} aria-hidden="true"/>{peerDone}: تحدثنا عنه</em>}</span>
    <span className="dx-prompt-actions">
      {ask && <button type="button" className="dx-prompt-ask" onClick={() => { feedback('selection'); ask(question); }}><Send size={14} aria-hidden="true"/>اسأل في المحادثة</button>}
      <button type="button" className="dx-prompt-done" aria-pressed={done} onClick={() => { if (!done) feedback('success'); onDone(!done); }}>
        <span className="dx-check" aria-hidden="true"><Check size={14}/></span>{done ? 'تحدثنا عنه' : 'تحدثنا عنه؟'}
      </button>
    </span>
  </div>;
}
