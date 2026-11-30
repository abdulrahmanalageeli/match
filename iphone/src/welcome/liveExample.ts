// The welcome's live example: Luna asks, a member answers, the words Luna understood
// light up and lift out as answers, and those answers settle on someone who shares them.
// Everything here is illustrative copy; no member data, no score.

type Answer = readonly [phrase: string, label: string, detail: string];
type Part = string | Answer;
export type LiveExample = {
  ask: string; parts: readonly Part[]; person: string; place: string; photo: string;
  agree: readonly string[]; talk: string;
};

export const liveExamples: readonly LiveExample[] = [
  {
    ask: 'وش يهمّك في شريك حياتك؟',
    parts: ['أبغى ', ['بيت هادئ', 'السكن', 'بيت مستقل وهادئ'], '، و', ['أهلي يكونون جزء من القرار', 'الأهل', 'شركاء في القرار'], '.'],
    person: 'عبدالله · ٣١', place: 'الرياض', photo: '/demo/portraits/abdullah.webp',
    agree: ['الأهل', 'السكن الهادئ'], talk: 'متى تكون الخطبة',
  },
  {
    ask: 'كيف تتخيّل يومكم بعد الزواج؟',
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

/** Plays the examples in a loop. `still` composes the first one without motion. Returns a stop function. */
export function playLiveExample({ stage, window: frame, thread, dots, agree }: LiveStage, still: boolean): () => void {
  let stopped = false;
  const timers = new Set<number>();
  const flights = new Set<Animation>();

  function wait(ms: number) {
    if (still) return Promise.resolve();
    return new Promise<void>((done, fail) => {
      const tick = () => {
        if (stopped) { fail(new Stopped()); return; }
        // A hidden app holds the story where it is instead of racing through it.
        if (document.hidden) { document.addEventListener('visibilitychange', tick, { once: true }); return; }
        done();
      };
      const id = window.setTimeout(() => { timers.delete(id); tick(); }, ms);
      timers.add(id);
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
  async function typeInto(bubble: HTMLElement, parts: readonly Part[]) {
    const caret = make('<span class="wd-live-caret"></span>');
    if (!still) bubble.append(caret);
    for (const part of parts) {
      const holder: Node = typeof part === 'string' ? document.createTextNode('') : make('<mark></mark>');
      bubble.insertBefore(holder, still ? null : caret);
      const text = typeof part === 'string' ? part : part[0];
      if (still) { holder.textContent = text; continue; }
      for (const ch of text) {
        holder.textContent += ch;
        await wait(ch === ' ' ? 30 : 44 + Math.random() * 26);
      }
      if (typeof part === 'string' && /[،.]/.test(part)) await wait(140);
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

  async function play(example: LiveExample, index: number) {
    dots.forEach((dot, i) => dot.toggleAttribute('data-on', i === index));
    thread.classList.remove('wd-live-leave');
    thread.replaceChildren();
    fit(false);
    agree.removeAttribute('data-on');
    await wait(450);
    show(make('<div class="wd-live-who"><img src="/brand/wudayn-emblem-v2.png" alt="" width="16" height="16">لونا</div>'));
    const ask = show(make('<div class="wd-live-bubble wd-live-luna"></div>'));
    ask.textContent = example.ask;
    await wait(950);
    const mine = show(make('<div class="wd-live-bubble wd-live-me"></div>'));
    await typeInto(mine, example.parts);
    await wait(420);
    const typing = still ? null : show(make('<div class="wd-live-typing"><i></i><i></i><i></i></div>'));
    const marks = [...mine.querySelectorAll('mark')];
    for (const mark of marks) { mark.classList.add('lit'); await wait(300); }
    await wait(520);
    typing?.remove();
    const answers = example.parts.filter((part): part is Answer => typeof part !== 'string');
    const row = make('<div class="wd-live-chips"></div>');
    answers.forEach(answer => { const c = make(chip(answer[1], answer[2])); c.classList.add('wd-live-ghost'); row.append(c); });
    thread.append(row);
    fit();
    await wait(380);
    const landed: Promise<void>[] = [];
    for (let i = 0; i < answers.length; i++) {
      await wait(i ? 170 : 0);
      landed.push(fly(marks[i], row.children[i] as HTMLElement, chip(answers[i][1], answers[i][2])));
    }
    await Promise.all(landed);
    await wait(700);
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
    await wait(300);
    const target = card.querySelector<HTMLElement>('.wd-live-agree')!;
    example.agree.forEach(text => { const c = make(chip(text)); c.classList.add('wd-live-ghost'); target.append(c); });
    fit();
    await wait(520);
    const settle = [...row.children].map((from, i) => {
      (from as HTMLElement).classList.add('wd-live-spent');
      return fly(from, target.children[i] as HTMLElement, chip(example.agree[i]), 30);
    });
    await Promise.all(settle);
    card.classList.add('wd-live-agreed');
    agree.setAttribute('data-on', '');
    if (still) return;
    await wait(3800);
    thread.classList.add('wd-live-leave');
    await wait(560);
  }

  void (async () => {
    try {
      for (let i = 0; !stopped; i = (i + 1) % liveExamples.length) {
        await play(liveExamples[i], i);
        if (still) break;
      }
    } catch (error) {
      if (!(error instanceof Stopped)) throw error;
    }
  })();

  const resize = () => fit(false);
  window.addEventListener('resize', resize);
  return () => {
    stopped = true;
    timers.forEach(id => window.clearTimeout(id));
    flights.forEach(flight => flight.cancel());
    window.removeEventListener('resize', resize);
    stage.querySelectorAll('.wd-live-flying').forEach(node => node.remove());
  };
}
