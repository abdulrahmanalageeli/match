// The welcome's live example: Luna asks, a member answers, the words Luna understood
// light up and lift out as answers, and those answers settle on someone who shares them.
// Everything here is illustrative copy; no member data, no score.

type Answer = readonly [phrase: string, label: string, detail: string];
type Part = string | Answer;
export type LiveExample = {
  ask: string; member: string; parts: readonly Part[]; person: string; place: string; photo: string;
  agree: readonly string[]; talk: string;
};

export const liveExamples: readonly LiveExample[] = [
  {
    ask: 'وش يهمّك في شريك حياتك؟', member: 'نورة · ٢٧',
    parts: ['أبغى ', ['بيت هادئ', 'السكن', 'بيت مستقل وهادئ'], '، و', ['أهلي يكونون جزء من القرار', 'الأهل', 'شركاء في القرار'], '.'],
    person: 'عبدالله · ٣١', place: 'الرياض', photo: '/demo/portraits/abdullah.webp',
    agree: ['الأهل', 'السكن الهادئ'], talk: 'متى تكون الخطبة',
  },
  {
    ask: 'كيف تتخيّل يومكم بعد الزواج؟', member: 'فيصل · ٣٢',
    parts: ['نسافر ', ['مرتين بالسنة', 'السفر', 'نحبه سوا'], '، ونسكن ', ['قريب من أهلي', 'السكن', 'قريب من الأهل'], '.'],
    person: 'سارة · ٢٩', place: 'جدة', photo: '/demo/portraits/hind-realistic-v2.webp',
    agree: ['السفر', 'القرب من الأهل'], talk: 'العمل بعد الزواج',
  },
];

const check = '<svg class="wd-live-tick" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const lock = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3M6 10h12q2 0 2 3v6q0 2-2 2H6q-2 0-2-2v-6q0-3 2-3Z"/></svg>';

class Stopped extends Error {}

export type LiveStage = {
  stage: HTMLElement;     // positioning context for flying answers
  window: HTMLElement;    // clips the conversation
  thread: HTMLElement;    // the conversation itself
  dots: HTMLElement[];    // which example is playing
  agree: HTMLElement;     // «تتفقون» in the headline
};

export type LivePlayer = {
  stop: () => void;
  /** Jump to an example; it plays from the start, then the rotation continues. */
  show: (index: number) => void;
  /** Hold the story where it is (the sign-up sheet is open). */
  pause: (paused: boolean) => void;
};

/** After this many rounds the welcome stays on a finished example instead of looping forever. */
const rounds = 3;

/** Plays the examples in a loop. `still` composes the first one without motion. */
export function playLiveExample({ stage, window: frame, thread, dots, agree }: LiveStage, still: boolean, onExample?: (index: number) => void): LivePlayer {
  let stopped = false, paused = false, run = 0;
  let resume: (() => void) | null = null;
  const timers = new Map<number, () => void>();
  const flights = new Set<Animation>();

  // Every wait belongs to the run that asked for it, so a replaced run can never continue.
  function wait(ms: number, mine: number) {
    if (still) return Promise.resolve();
    return new Promise<void>((done, fail) => {
      const tick = () => {
        if (stopped || mine !== run) { fail(new Stopped()); return; }
        // A hidden app or an open sheet holds the story where it is.
        if (document.hidden) { document.addEventListener('visibilitychange', tick, { once: true }); return; }
        if (paused) { resume = tick; return; }
        done();
      };
      const id = window.setTimeout(() => { timers.delete(id); tick(); }, ms);
      timers.set(id, tick);
    });
  }
  const make = (html: string) => {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild as HTMLElement;
  };
  function fit(animate = true) {
    // The conversation grows downward; on short screens it scrolls up like a chat.
    const overflow = Math.max(0, thread.scrollHeight - frame.clientHeight);
    thread.style.transition = animate && !still ? '' : 'none';
    thread.style.transform = overflow ? `translateY(${-overflow}px)` : '';
    frame.toggleAttribute('data-scrolled', overflow > 0);
  }
  function show<T extends HTMLElement>(node: T) {
    node.setAttribute('data-step', '');
    thread.append(node);
    fit();
    if (still) node.classList.add('in');
    else requestAnimationFrame(() => requestAnimationFrame(() => node.classList.add('in')));
    return node;
  }
  async function typeInto(bubble: HTMLElement, parts: readonly Part[], mine: number) {
    const caret = make('<span class="wd-live-caret"></span>');
    if (!still) bubble.append(caret);
    for (const part of parts) {
      const holder: Node = typeof part === 'string' ? document.createTextNode('') : make('<mark></mark>');
      bubble.insertBefore(holder, still ? null : caret);
      const text = typeof part === 'string' ? part : part[0];
      if (still) { holder.textContent = text; continue; }
      for (const ch of text) {
        holder.textContent += ch;
        await wait(ch === ' ' ? 30 : 44 + Math.random() * 26, mine);
      }
      if (typeof part === 'string' && /[،.]/.test(part)) await wait(140, mine);
    }
    caret.remove();
    fit();
  }
  function fly(from: Element, to: HTMLElement, html: string, lift = 22) {
    // The answer lifts out of where it was said and settles where it belongs.
    const land = () => { to.classList.remove('wd-live-ghost'); to.classList.add('wd-live-landed'); };
    if (still) { land(); return Promise.resolve(); }
    const box = stage.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
    const clone = make(html);
    clone.classList.add('wd-live-flying');
    clone.setAttribute('aria-hidden', 'true');
    Object.assign(clone.style, { left: `${b.left - box.left}px`, top: `${b.top - box.top}px`, width: `${b.width}px` });
    stage.append(clone);
    const dx = a.left + a.width / 2 - (b.left + b.width / 2), dy = a.top + a.height / 2 - (b.top + b.height / 2);
    const flight = clone.animate([
      { transform: `translate(${dx}px, ${dy}px) scale(.5)`, opacity: 0, filter: 'blur(3px)' },
      { transform: `translate(${dx * .42}px, ${dy * .42 - lift}px) scale(1.06)`, opacity: 1, filter: 'blur(0)', offset: .5 },
      { transform: 'none', opacity: 1, filter: 'blur(0)' },
    ], { duration: 760, easing: 'cubic-bezier(.32,.72,0,1)' });
    flights.add(flight);
    return flight.finished.then(() => { land(); clone.remove(); }, () => clone.remove()).finally(() => flights.delete(flight));
  }
  const chip = (label: string, detail?: string) =>
    `<span class="wd-live-chip">${check}<b>${label}</b>${detail ? ` <small>${detail}</small>` : ''}</span>`;

  async function play(example: LiveExample, index: number, last: boolean, mine: number) {
    dots.forEach((dot, i) => { dot.toggleAttribute('data-on', i === index); dot.setAttribute('aria-pressed', String(i === index)); });
    onExample?.(index);
    thread.classList.remove('wd-live-leave');
    thread.replaceChildren();
    fit(false);
    agree.removeAttribute('data-on');
    await wait(450, mine);
    show(make('<div class="wd-live-who"><img src="/brand/wudayn-emblem-v2.png" alt="" width="16" height="16">لونا <small>· تتعرّف عليك في وُدَين</small></div>'));
    const ask = show(make('<div class="wd-live-bubble wd-live-luna"></div>'));
    ask.textContent = example.ask;
    await wait(950, mine);
    const name = show(make('<div class="wd-live-who wd-live-who--member"></div>'));
    name.textContent = example.member;
    const bubble = show(make('<div class="wd-live-bubble wd-live-me"></div>'));
    await typeInto(bubble, example.parts, mine);
    await wait(420, mine);
    const typing = still ? null : show(make('<div class="wd-live-typing"><i></i><i></i><i></i></div>'));
    const marks = [...bubble.querySelectorAll('mark')];
    for (const mark of marks) { mark.classList.add('lit'); await wait(300, mine); }
    await wait(520, mine);
    typing?.remove();
    const answers = example.parts.filter((part): part is Answer => typeof part !== 'string');
    const row = make('<div class="wd-live-chips"></div>');
    answers.forEach(answer => { const c = make(chip(answer[1], answer[2])); c.classList.add('wd-live-ghost'); row.append(c); });
    thread.append(row);
    fit();
    await wait(380, mine);
    const landed: Promise<void>[] = [];
    for (let i = 0; i < answers.length; i++) {
      await wait(i ? 170 : 0, mine);
      landed.push(fly(marks[i], row.children[i] as HTMLElement, chip(answers[i][1], answers[i][2])));
    }
    await Promise.all(landed);
    await wait(700, mine);
    const card = show(make(`<div class="wd-live-match">
      <div class="wd-live-match-head"><span class="wd-live-avatar"><img src="${example.photo}" alt="" width="52" height="52"><i>${lock}</i></span>
        <div><h3></h3><p></p></div></div>
      <div class="wd-live-rows">
        <div class="wd-live-row" data-kind="agree"><b>اتفقتما على</b><span class="wd-live-agree"></span></div>
        <div class="wd-live-row" data-kind="talk"><b>للنقاش</b><span class="wd-live-talk"></span></div>
      </div></div>`));
    card.querySelector('h3')!.textContent = example.person;
    card.querySelector('p')!.textContent = `${example.place} · الصورة تظهر بعد القبول`;
    card.querySelector('.wd-live-talk')!.textContent = example.talk;
    await wait(300, mine);
    const target = card.querySelector<HTMLElement>('.wd-live-agree')!;
    example.agree.forEach(text => { const c = make(chip(text)); c.classList.add('wd-live-ghost'); target.append(c); });
    fit();
    await wait(520, mine);
    const settle = [...row.children].map((from, i) => {
      (from as HTMLElement).classList.add('wd-live-spent');
      return fly(from, target.children[i] as HTMLElement, chip(example.agree[i]), 30);
    });
    await Promise.all(settle);
    card.classList.add('wd-live-agreed');
    agree.setAttribute('data-on', '');
    if (still || last) return;
    await wait(4400, mine);
    thread.classList.add('wd-live-leave');
    await wait(560, mine);
  }

  function clear() {
    const pending = [...timers.values()];
    timers.forEach((_, id) => window.clearTimeout(id));
    timers.clear();
    pending.forEach(tick => tick());
    flights.forEach(flight => flight.cancel());
    stage.querySelectorAll('.wd-live-flying').forEach(node => node.remove());
  }
  function start(from: number) {
    const mine = ++run;
    clear();
    void (async () => {
      try {
        const total = rounds * liveExamples.length;
        for (let step = 0, i = from; !stopped && mine === run; step++, i = (i + 1) % liveExamples.length) {
          await play(liveExamples[i], i, still || step === total - 1, mine);
          if (still || step === total - 1) break;
        }
      } catch (error) {
        if (!(error instanceof Stopped)) throw error;
      }
    })();
  }
  start(0);

  const resize = () => fit(false);
  window.addEventListener('resize', resize);
  return {
    stop() {
      stopped = true;
      clear();
      window.removeEventListener('resize', resize);
    },
    show(index) { if (!stopped) start(index); },
    pause(next) {
      paused = next;
      flights.forEach(flight => next ? flight.pause() : flight.play());
      if (!next && resume) { const tick = resume; resume = null; tick(); }
    },
  };
}
