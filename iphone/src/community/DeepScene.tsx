import { useId, useState, type ReactNode } from 'react';
import { Check, MessageCircle } from '../BrandIcons';
import { feedback } from '../feedback/haptics';
import type { DeepSection, DeepSnapshot } from './deepCompatibilityModel';

type Kind = DeepSnapshot['findings'][number]['kind'];
type Section = DeepSection;

const W = 340, H = 150;
const stars: [number, number][] = [[30,26],[62,112],[96,40],[250,30],[292,104],[318,58],[140,18],[22,78],[276,14],[200,22]];

/* Where the two lights sit in each chapter's scene (x is physical; you are on the right in RTL). */
const seats: Record<Section, { own: [number, number]; peer: [number, number]; r?: number }> = {
  summary: { own: [244, 80], peer: [96, 80], r: 14 },
  strengths: { own: [200, 92], peer: [140, 92] },
  differences: { own: [262, 60], peer: [78, 60] },
  patterns: { own: [250, 84], peer: [90, 84], r: 14 },
  expectations: { own: [262, 92], peer: [78, 92] },
  friction: { own: [238, 92], peer: [102, 92] },
  conversation: { own: [224, 98], peer: [116, 98] },
  conclusion: { own: [186, 108], peer: [154, 108], r: 14 },
};

/* An illustrated scene for each chapter: two lights, one for each of you, and what passes between them.
   Purely decorative; it never encodes a score. Motion is CSS-only and switched off for reduced motion. */
export function CoupleScene({ section, kind, ownLabel, peerName }: { section: Section; kind: Kind; ownLabel: string; peerName: string }) {
  const id = useId().replace(/:/g, '');
  const seat = seats[section], r = seat.r ?? 17;
  const [ox, oy] = seat.own, [px, py] = seat.peer;
  const line = 'rgba(255,255,255,.55)', faint = 'rgba(255,255,255,.22)';
  const art: Record<Section, ReactNode> = {
    // ملخص التوافق: one shared orbit around a common centre
    summary: <g className="dx-orbit">
      <ellipse cx="170" cy="80" rx="74" ry="30" stroke={faint} strokeWidth="1.2"/>
      <ellipse className="dx-orbit-glow" cx="170" cy="80" rx="74" ry="30" stroke="#fff" strokeOpacity=".8" strokeWidth="1.6" pathLength="100" strokeDasharray="10 90" strokeLinecap="round"/>
      <circle cx="170" cy="80" r="4" fill="#fff" className="dx-core"/>
      <circle cx="170" cy="80" r="16" stroke={faint} className="dx-core-ring"/>
    </g>,
    // ما يجمعكما: one shared glow, sparks rising
    strengths: <g className="dx-merge">
      <circle cx="170" cy="92" r="50" fill={`url(#${id}-halo)`}/>
      {[0,1,2,3,4].map(i=><circle key={i} className="dx-rise" cx={150+i*10} cy="104" r={i%2?1.6:2.2} fill="#ffd9e6" style={{animationDelay:`${i*.55}s`}}/>)}
      <path className="dx-thread" d={`M${px} ${py}C${px+16} 62 ${ox-16} 62 ${ox} ${oy}`} stroke="#fff" strokeOpacity=".7" strokeWidth="1.4" pathLength="100"/>
    </g>,
    // ما قد تختلفان عليه: two paths that cross once and carry on
    differences: <g>
      <path className="dx-thread" d={`M${px} ${py}C140 60 150 128 230 128S300 118 320 112`} stroke={line} strokeWidth="1.4" pathLength="100"/>
      <path className="dx-thread dx-thread-late" d={`M${ox} ${oy}C200 60 190 128 110 128S40 118 20 112`} stroke="#f3d3df" strokeOpacity=".75" strokeWidth="1.4" pathLength="100"/>
      <circle className="dx-meet" cx="170" cy="96" r="4" fill="#fff"/>
    </g>,
    // تفاعل شخصيتيكما: two waves weaving through each other
    patterns: <g>
      <path className="dx-wave" d="M20 84 C55 58 95 110 130 84 S205 58 250 84 S305 110 320 84" stroke={line} strokeWidth="1.5" pathLength="100"/>
      <path className="dx-wave dx-wave-b" d="M20 84 C55 110 95 58 130 84 S205 110 250 84 S305 58 320 84" stroke="#f3d3df" strokeOpacity=".7" strokeWidth="1.5" pathLength="100"/>
      {[90,130,170,210,250].map((x,i)=><circle key={x} className="dx-knot" cx={x} cy="84" r="2.2" fill="#fff" style={{animationDelay:`${i*.25}s`}}/>)}
    </g>,
    // التوقعات المتبادلة: each light reaches towards the other; the beams meet halfway
    expectations: <g>
      <path className="dx-beam" d={`M${ox-r} ${oy}L178 ${oy}`} stroke={`url(#${id}-beam-own)`} strokeWidth="10" strokeLinecap="round" opacity=".55"/>
      <path className="dx-beam dx-beam-peer" d={`M${px+r} ${py}L162 ${py}`} stroke={`url(#${id}-beam-peer)`} strokeWidth="10" strokeLinecap="round" opacity=".55"/>
      <circle className="dx-meet" cx="170" cy={oy} r="5" fill="#fff"/>
      <path d={`M${px} ${py-34}a${(ox-px)/2} 40 0 0 1 ${ox-px} 0`} stroke={faint} strokeDasharray="2 6" strokeLinecap="round"/>
    </g>,
    // نقاط تستحق الانتباه: a gentle tension between you that eases and returns
    friction: <g>
      <path className="dx-spring" d={`M${px+r+4} ${py} l9 -10 l12 20 l12 -20 l12 20 l12 -20 l12 20 l12 -20 l12 20 l12 -20 l9 10`} stroke={line} strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round"/>
      <circle className="dx-gap-pulse" cx="170" cy={py} r="6" stroke="#fff" strokeWidth="1.3"/>
    </g>,
    // أسئلة للنقاش: speech bubbles taking turns
    conversation: <g className="dx-talk">
      <path className="dx-bubble dx-bubble-own" d={`M${ox-6} 38h34a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10h-18l-9 8v-8h-7a10 10 0 0 1-10-10V48a10 10 0 0 1 10-10Z`} fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.5)" strokeWidth="1.2"/>
      <path className="dx-bubble dx-bubble-peer" d={`M${px-38} 38h34a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10h-7v8l-9-8h-18a10 10 0 0 1-10-10V48a10 10 0 0 1 10-10Z`} fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.5)" strokeWidth="1.2"/>
      {[0,1,2].map(i=><circle key={'o'+i} className="dx-dot" cx={ox+5+i*8} cy="54" r="2" fill="#fff" style={{animationDelay:`${i*.18}s`}}/>)}
      {[0,1,2].map(i=><circle key={'p'+i} className="dx-dot" cx={px-27+i*8} cy="54" r="2" fill="#fff" style={{animationDelay:`${1.4+i*.18}s`}}/>)}
      <path className="dx-thread" d={`M${px} ${py}C${px+30} 76 ${ox-30} 76 ${ox} ${oy}`} stroke="#fff" strokeOpacity=".6" strokeWidth="1.3" pathLength="100"/>
    </g>,
    // مستقبلكما: a road to the horizon, a light rising where it meets the sky
    conclusion: <g>
      <circle className="dx-dawn" cx="170" cy="62" r="26" fill={`url(#${id}-halo)`}/>
      <path d="M20 62H320" stroke={faint} strokeWidth="1"/>
      <path className="dx-road" d="M170 64 L120 150 M170 64 L220 150" stroke={line} strokeWidth="1.3" strokeLinecap="round" pathLength="100"/>
      {[0,1,2,3].map(i=><path key={i} className="dx-lane" d={`M170 ${74+i*20}v10`} stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" strokeLinecap="round" style={{animationDelay:`${i*.45}s`}}/>)}
    </g>,
  };
  return <div className="dx-scene" data-section={section} data-kind={kind} aria-hidden="true">
    <svg viewBox={`0 0 ${W} ${H}`} fill="none">
      <defs>
        <radialGradient id={`${id}-own`} cx="40%" cy="35%" r="70%"><stop stopColor="#ffe9f1"/><stop offset=".45" stopColor="#e39ab4"/><stop offset="1" stopColor="#a8456b"/></radialGradient>
        <radialGradient id={`${id}-peer`} cx="40%" cy="35%" r="70%"><stop stopColor="#ffffff"/><stop offset=".5" stopColor="#f3d6e0"/><stop offset="1" stopColor="#c48aa0"/></radialGradient>
        <radialGradient id={`${id}-halo`}><stop stopColor="#fff" stopOpacity=".55"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></radialGradient>
        <linearGradient id={`${id}-beam-own`} x1="1" x2="0"><stop stopColor="#ffb7cf" stopOpacity=".9"/><stop offset="1" stopColor="#ffb7cf" stopOpacity="0"/></linearGradient>
        <linearGradient id={`${id}-beam-peer`}><stop stopColor="#fff" stopOpacity=".9"/><stop offset="1" stopColor="#fff" stopOpacity="0"/></linearGradient>
        <filter id={`${id}-soft`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="6"/></filter>
      </defs>
      <g className="dx-stars">{stars.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i%3?1:1.5} fill="#fff" style={{animationDelay:`${i*.37}s`}}/>)}</g>
      {art[section]}
      {kind === 'incompatibility' && <g className="dx-gap"><circle className="dx-gap-pulse" cx="170" cy={oy} r="5" stroke="#fff" strokeWidth="1.4"/></g>}
      <g className={`dx-orb dx-orb-peer${section==='summary'?' dx-orbit-peer':''}`}><circle cx={px} cy={py} r={r+9} fill="#fff" opacity=".22" filter={`url(#${id}-soft)`}/><circle cx={px} cy={py} r={r} fill={`url(#${id}-peer)`}/></g>
      <g className={`dx-orb dx-orb-own${section==='summary'?' dx-orbit-own':''}`}><circle cx={ox} cy={oy} r={r+9} fill="#ffb7cf" opacity=".3" filter={`url(#${id}-soft)`}/><circle cx={ox} cy={oy} r={r} fill={`url(#${id}-own)`}/></g>
    </svg>
    <span className="dx-name dx-name-own" style={{left:`${ox/W*100}%`,top:`${(oy+r+5)/H*100}%`}}>{ownLabel}</span>
    <span className="dx-name dx-name-peer" style={{left:`${px/W*100}%`,top:`${(py+r+5)/H*100}%`}}>{peerName}</span>
  </div>;
}

/* Party letters in the reading («أ»، «ب»، «الطرف أ») become the names of the two of you. */
export function NamedText({ text, ownSide, peerName }: { text: string; ownSide: 'أ' | 'ب'; peerName: string }): ReactNode {
  const parts = text.split(/((?:الطرف\s)?(?<![ء-ي])[أب](?![ء-يً-ْ]))/);
  return parts.map((part, i) => {
    const letter = part.replace('الطرف', '').trim();
    if (i % 2 === 0 || (letter !== 'أ' && letter !== 'ب')) return part;
    const mine = letter === ownSide;
    return <b key={i} className="dx-person" data-side={mine ? 'own' : 'peer'}>{mine ? 'أنت' : peerName}</b>;
  });
}

/* The closing question as something the two of you can tick off together. */
export function PromptCard({ children, label = 'سؤال بينكما' }: { children: ReactNode; label?: string }) {
  const [done, setDone] = useState(false);
  return <div className="wd-deep-discussion-prompt dx-prompt" data-done={done || undefined}>
    <span className="wd-deep-prompt-icon" aria-hidden="true"><MessageCircle size={16}/></span>
    <span className="dx-prompt-copy"><small>{label}</small>{children}</span>
    <button type="button" className="dx-prompt-done" aria-pressed={done} onClick={() => { if (!done) feedback('success'); setDone(!done); }}>
      <span className="dx-check" aria-hidden="true"><Check size={14}/></span>{done ? 'تحدثنا عنه' : 'تحدثنا عنه؟'}
    </button>
  </div>;
}
