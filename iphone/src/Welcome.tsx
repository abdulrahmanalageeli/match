import { membershipPriceLabel } from './membershipPricing';
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { preload } from 'react-dom';
import { ArrowLeft } from './BrandIcons';
import { feedback } from './feedback/haptics';
import { LogoHero } from './onboarding/LogoHero';
import { useDevicePreferences, useSystemReducedMotion } from './settings/preferences';
import { liveExamples, playLiveExample, type LivePlayer } from './welcome/liveExample';
import './welcome/welcomeLive.css';

export type RegisterEntry = 'apple' | 'google' | 'email';
type WelcomeProps = {
  onRegister: (entry: RegisterEntry) => void; onLogin: () => void; onPrivacy: () => void;
  onGuide?: () => void; skipOpening?: boolean;
  /** Apple and Google are offered where the native sign-in exists (iOS). */
  social?: boolean;
  /** The sign-up sheet, kept by the app so Back from registration returns to it. */
  sheet?: boolean; onSheet?: (open: boolean) => void;
  onDemo?: () => void; onDemoIntake?: () => void; replayIntro?: boolean;
};

// The two halves of the emblem meet once per app session; later visits arrive composed.
let arrivalSeen = false;
// The header emblem (px) and the size its artwork is drawn at.
const MARK_DOCKED = 36, MARK_ART = 140;

function AppleMark() {
  return <svg width="17" height="20" viewBox="0 0 17 20" fill="currentColor" aria-hidden="true"><path d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.3.8 1.4 0 2.3-1.2 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.7-1-2.7-4ZM11.6 3c.7-.9 1.2-2 1-3.2-1 .1-2.3.7-3 1.6-.7.8-1.2 2-1.1 3.1 1.2.1 2.3-.6 3.1-1.5Z"/></svg>;
}
function GoogleMark() {
  return <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>;
}

export function Welcome({ onRegister, onLogin, onPrivacy, onGuide, skipOpening = false, replayIntro = false, social = false, sheet: sheetProp, onSheet }: WelcomeProps) {
  preload('/demo/portraits/abdullah.webp', { as: 'image' });
  preload('/brand/registration/logo-him.webp', { as: 'image', fetchPriority: 'high' });
  preload('/brand/registration/logo-her.webp', { as: 'image', fetchPriority: 'high' });
  const { value } = useDevicePreferences();
  const systemReduced = useSystemReducedMotion();
  const reduced = value.reducedMotion || systemReduced;
  const [arriving, setArriving] = useState(() => !skipOpening && (replayIntro || !arrivalSeen) && !reduced && !document.hidden);
  const [ownSheet, setOwnSheet] = useState(false);
  const sheet = sheetProp ?? ownSheet;
  const setSheet = (open: boolean) => { if (onSheet) onSheet(open); else setOwnSheet(open); };
  const root = useRef<HTMLElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const markArt = useRef<HTMLSpanElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const thread = useRef<HTMLDivElement>(null);
  const agree = useRef<HTMLElement>(null);
  const dots = useRef<HTMLDivElement>(null);
  const player = useRef<LivePlayer | null>(null);
  const example = useRef(0);
  const [turn, setTurn] = useState(0);
  const yours = turn === liveExamples.length;
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  const cta = useRef<HTMLButtonElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; id: number } | null>(null);

  useLayoutEffect(() => { arrivalSeen = true; }, []);

  // Arrival: the emblem's two halves meet at the centre and the name writes itself in. Then the emblem docks
  // into the header and the page composes itself around it. Tap skips it.
  useLayoutEffect(() => {
    if (!arriving) return;
    const node = mark.current, art = markArt.current;
    if (!node || !art) { setArriving(false); return; }
    // The emblem is drawn at its full arrival size and only ever scaled down, so it stays sharp
    // (a small emblem scaled up is drawn from a small bitmap and looks soft on device).
    const box = node.getBoundingClientRect();
    const scale = Math.min(MARK_ART, innerWidth * .36) / MARK_ART;
    const dx = innerWidth / 2 - box.left - MARK_ART * scale / 2, dy = innerHeight * .44 - box.top - MARK_ART * scale / 2;
    const docked = art.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})` },
      // Hold at the centre, then ease only the move into the header.
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, offset: .74, easing: 'cubic-bezier(.32,.72,0,1)' },
      { transform: `scale(${MARK_DOCKED / MARK_ART})` },
    ], { duration: 3300, fill: 'backwards' });
    // The page starts composing while the emblem is still settling into place.
    const compose = window.setTimeout(() => setArriving(false), 2850);
    const skip = () => { docked.finish(); setArriving(false); };
    window.addEventListener('pointerdown', skip, { once: true });
    window.addEventListener('keydown', skip, { once: true });
    return () => {
      window.clearTimeout(compose);
      window.removeEventListener('pointerdown', skip); window.removeEventListener('keydown', skip);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The live example starts once the page has composed (immediately for returning visits).
  useEffect(() => {
    if (arriving || !root.current || !frame.current || !thread.current || !agree.current || !dots.current) return;
    const live = playLiveExample({
      stage: root.current, window: frame.current, thread: thread.current, agree: agree.current,
      dots: [...dots.current.children] as HTMLElement[],
    }, reduced, index => { example.current = index; setTurn(index); });
    player.current = live;
    return () => { live.stop(); player.current = null; };
  }, [arriving, reduced]);
  // The story waits behind the sign-up sheet instead of moving under it.
  useEffect(() => { player.current?.pause(sheet); }, [sheet, arriving]);

  function showExample(index: number) {
    // The examples, then «جرّب بنفسك» as the last stop.
    const stops = liveExamples.length + 1;
    const next = (index + stops) % stops;
    feedback('selection');
    player.current?.show(next);
  }
  function startSwipe(event: ReactPointerEvent<HTMLElement>) {
    if (event.pointerType === 'mouse' || (event.target as HTMLElement).closest('button')) return;
    swipe.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
  }
  function endSwipe(event: ReactPointerEvent<HTMLElement>) {
    const start = swipe.current;
    swipe.current = null;
    if (!start || start.id !== event.pointerId) return;
    const dx = event.clientX - start.x, dy = event.clientY - start.y;
    // In Arabic the next page lies to the left, so a swipe to the right brings it in.
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) showExample(example.current + (dx > 0 ? 1 : -1));
  }

  // The sheet keeps focus inside it, closes on Escape, and returns focus to the button.
  useEffect(() => {
    if (!sheet) return;
    const panel = sheetRef.current;
    requestAnimationFrame(() => panel?.querySelector<HTMLButtonElement>('.wd-live-auth button')?.focus({ preventScroll: true }));
    const keys = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setSheet(false); }
      if (event.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>('button')];
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keys);
    return () => { document.removeEventListener('keydown', keys); cta.current?.focus({ preventScroll: true }); };
  }, [sheet]);

  function begin() { feedback('selection'); setSheet(true); }
  function choose(entry: RegisterEntry) { feedback('selection'); onRegister(entry); }
  function grab(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('button')) return;
    drag.current = { y: event.clientY, id: event.pointerId };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.style.transition = 'none';
  }
  function pull(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const dy = event.clientY - drag.current.y;
    event.currentTarget.style.transform = `translateY(${dy > 0 ? dy : dy / 6}px)`;
  }
  function release(event: ReactPointerEvent<HTMLDivElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const dy = event.clientY - drag.current.y;
    drag.current = null;
    event.currentTarget.style.transition = '';
    event.currentTarget.style.transform = '';
    if (dy > 90) setSheet(false);
  }

  return <main ref={root} className="nf-welcome wd-live" dir="rtl" aria-labelledby="arrival-heading"
    data-arriving={arriving || undefined} data-sheet={sheet || undefined}>
    {arriving && <div className="wd-live-intro" aria-hidden="true">
      <div className="wd-live-intro-name"><b>وُدَين</b><span>من الوُدّ؛ محبّة وألفة بين اثنين.</span></div>
    </div>}
    <div className="wd-live-page" inert={sheet || arriving || undefined}>
      <header className="wd-live-top">
        <span className="wd-live-brand" role="img" aria-label="وُدَين"><span ref={mark} className="wd-live-mark"><span ref={markArt} className="wd-live-mark-art"><LogoHero size="small"/></span></span><b aria-hidden="true">وُدَين</b></span>
        <button type="button" className="nf-mast-login wd-live-login" onClick={onLogin}>لدي حساب</button>
      </header>

      <section className="wd-live-demo" aria-label="مثال توضيحي لطريقة عمل وُدَين"
        onPointerDown={startSwipe} onPointerUp={endSwipe} onPointerCancel={() => { swipe.current = null; }}>
        <div className="wd-live-meta">
          <span className="wd-live-tag" data-yours={yours || undefined}><i/>{yours ? 'دورك · بدون تسجيل' : <>مثال توضيحي<span className="wd-live-tag-more"> · كيف يعمل وُدَين</span></>}</span>
          <div ref={dots} className="wd-live-dots" role="group" aria-label="الأمثلة">
            {liveExamples.map((item, index) => <button key={item.person} type="button" aria-label={`المثال ${index + 1}: ${item.person}`} aria-pressed={index === turn} onClick={() => showExample(index)}><i/></button>)}
            <button type="button" className="wd-live-try" aria-pressed={yours} onClick={() => showExample(liveExamples.length)}>جرّب بنفسك</button>
          </div>
        </div>
        <p className="wd-live-sr">تسألك لونا عمّا يهمّك، وتفهم من كلامك إجاباتك، ثم يعرض لك وُدَين من يشاركك هذه الأولويات وما يحتاج نقاشًا بينكما. الصورة تظهر بعد القبول. وبعد المثالين تقدر تجرّب بنفسك وتختار إجابتك.</p>
        <div ref={frame} className="wd-live-window" aria-hidden="true" aria-live="polite"><div ref={thread} className="wd-live-thread"/></div>
      </section>

      <div className="wd-live-copy">
        <h1 id="arrival-heading"><span>شخص ترتاح له.</span> <span className="wd-live-soft">وحياة <em ref={agree}>تتفقون</em> عليها.</span></h1>
      </div>
      <div className="wd-live-actions">
        <button ref={cta} type="button" className="nf-join wd-live-cta" onClick={begin} aria-haspopup="dialog" aria-expanded={sheet}>
          <span>ابدأ طلب العضوية</span><ArrowLeft size={18} aria-hidden="true"/>
        </button>
        <p className="wd-live-fine">التقديم مجاني <i/> نراجع كل طلب بعناية{onGuide && <> <i/> <button type="button" onClick={onGuide}>جولة في وُدَين</button></>}</p>
      </div>
    </div>

    <div className="wd-live-scrim" aria-hidden="true" onClick={() => setSheet(false)}/>
    <div ref={sheetRef} className="wd-live-sheet" role="dialog" aria-modal="true" aria-labelledby="welcome-sheet-heading"
      inert={!sheet || undefined} aria-hidden={!sheet || undefined}
      onPointerDown={grab} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}>
      <span className="wd-live-grab" aria-hidden="true"/>
      <h2 id="welcome-sheet-heading">طلب العضوية</h2>
      <p className="wd-live-lead">اختر طريقة التسجيل، وبعدها نكمّل ملفك ونتحاور قليلًا مع لونا.</p>
      <div className="wd-live-auth">
        {social && <>
          <button type="button" data-provider="apple" onClick={() => choose('apple')}><AppleMark/><span>المتابعة مع <bdi>Apple</bdi></span></button>
          <button type="button" data-provider="google" onClick={() => choose('google')}><GoogleMark/><span>المتابعة مع <bdi>Google</bdi></span></button>
        </>}
        <button type="button" data-provider="email" onClick={() => choose('email')}>المتابعة بالبريد الإلكتروني</button>
      </div>
      <ul className="wd-live-facts" aria-label="قبل أن تبدأ">
        <li><strong>عضوية مجانية ومدفوعة</strong>بالمجانية تتصفح الملفات، تبدي اهتمامك، تقبل طلبات التعارف وتتحدث مع من تتعارف معه. المميزة اختيارية لإرسال الطلبات وتفاصيل التوافق: {membershipPriceLabel()} شهريًا.</li>
        <li><strong>من يرى ماذا</strong>يرى الأعضاء اسمك المعروض وعمرك ومدينتك ونبذتك وما تختار نشره من تفاصيل وصور. تفضيلاتك في الشريك وحوارك مع لونا يبقيان خاصَّين.</li>
      </ul>
      <p className="wd-live-terms">نعرض عليك <button type="button" onClick={onPrivacy}>الشروط والخصوصية</button> لتراجعها قبل إنشاء الحساب.</p>
      <button type="button" className="wd-live-member" onClick={() => { setSheet(false); onLogin(); }}>لدي حساب بالفعل</button>
    </div>
  </main>;
}
