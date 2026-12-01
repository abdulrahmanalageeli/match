import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import preferences from '../../src/compatibility/catalog.json' with { type: 'json' };
import personality from '../../src/compatibility/personality-catalog.json' with { type: 'json' };
import openingPrompts from '../../src/interview/opening-prompts.json' with { type: 'json' };
import { initialInterviewDocument } from '../../api/_lib/interview.mjs';
const require = createRequire(import.meta.url);
export const { chromium } = require('/opt/npm-tools/node_modules/playwright');
export const OUT = process.env.OUT || '/home/claude/r/qs/out';
export const expectedIds = [
  ...preferences.dimensions.flatMap(({ id }) => id === 'residence_plan' ? ['preference:residence_plan:self'] : [`preference:${id}:self`, `preference:${id}:partner`]),
  ...personality.map(({ id }) => `personality:${id}:self`),
].sort();
export const opening = 'أرغب في الإنجاب وأفضّل شريكًا يرغب في الإنجاب. أحب كثيرًا أفهم وجهات نظر أو أفكار تختلف عن رأيي.';
export const firstId = 'preference:children_plan:self', firstPartnerId = 'preference:children_plan:partner';
export const proposal = { id: firstId, kind: 'preference', fieldId: 'children_plan', side: 'self', values: ['A'], summary: 'اقتراح من مقدمتك', needsClarification: false, evidence: [{ turnId: 'intro', quote: 'أرغب في الإنجاب' }] };
export const supported = [
  { ...proposal, id: 'personality:explore_views:self', kind: 'personality', fieldId: 'explore_views', values: ['E'], evidence: [{ turnId: 'intro', quote: 'أحب كثيرًا أفهم وجهات نظر أو أفكار تختلف عن رأيي' }] },
  proposal,
  { ...proposal, id: firstPartnerId, side: 'partner', evidence: [{ turnId: 'intro', quote: 'أفضّل شريكًا يرغب في الإنجاب' }] },
];
export { openingPrompts, initialInterviewDocument };
export function makeMock(state) {
  // state: {snapshot, calls, mode:{suggestions:n}, releaseOpening promise}
  return async route => {
    const { hostname, pathname } = new URL(route.request().url());
    if (hostname !== '127.0.0.1') return route.abort();
    if (pathname !== '/api/interview') return route.continue();
    const payload = route.request().postDataJSON();
    state.calls.push(payload);
    const s = state;
    switch (payload.action) {
      case 'load': break;
      case 'start':
        s.snapshot = { document: initialInterviewDocument(true), revision: s.snapshot.revision + 1, coverage: { answered: 0, required: expectedIds.length } };
        break;
      case 'draft':
        s.snapshot = { ...s.snapshot, revision: s.snapshot.revision + 1, document: { ...s.snapshot.document, draftAnswer: payload.answer } };
        break;
      case 'answer':
        if (payload.skip) {
          s.snapshot = { ...s.snapshot, revision: s.snapshot.revision + 1, document: { ...s.snapshot.document, status: 'review', currentQuestion: null, lastRequestId: payload.requestId } };
          break;
        }
        await s.openingGate;
        s.snapshot = { revision: s.snapshot.revision + 1, carryForwardIds: supported.slice(0, s.suggestions).map(p => p.id), coverage: { answered: s.suggestions, required: expectedIds.length }, document: {
          ...s.snapshot.document, status: 'review', currentQuestion: null, pendingAnalysis: false, draftAnswer: '',
          turns: [{ id: 'intro', topic: 'intent', question: s.snapshot.document.currentQuestion?.text ?? openingPrompts.introduction, answer: payload.answer, skipped: false }],
          lastMode: 'luna', lastRequestId: payload.requestId, proposals: supported.slice(0, s.suggestions),
        } };
        if (payload.openingFlow) { s.snapshot.document.status = 'active'; s.snapshot.document.currentQuestion = { topic: 'intent', text: openingPrompts.nextStep, suggestions: [] }; }
        break;
      case 'directConfirm':
      case 'structuredConfirm':
        s.snapshot = { revision: s.snapshot.revision + 1, coverage: { answered: payload.choices.length, required: payload.choices.length }, structuredConfirmation: true, inferredPartnerIds: payload.inferredPartnerIds,
          document: { ...s.snapshot.document, status: 'confirmed', confirmed: payload.choices.map(choice => { const [kind, fieldId, side] = choice.id.split(':'); return { ...proposal, ...choice, kind, fieldId, side }; }) } };
        break;
      case 'choiceHelp':
        return route.fulfill({ json: { document: null, revision: s.snapshot.revision, choiceHelp: !payload.answer
          ? { message: 'الخيارات تختلف في قرارك بشأن الأطفال.', explanations: { A: 'الإنجاب جزء من خطتك.', B: 'تفضّل حياة بدون أطفال.', C: 'تحتاج وقتًا لتحديد رغبتك.' } }
          : payload.answer === 'ما أدري'
            ? { message: 'تقصد إنك محتار أو إنك ما تبي أطفال؟', code: null }
            : { message: 'وصفت قرارًا ما حسمته إلى الآن.', code: 'C' } } });
      default: throw Error('Unexpected interview action: ' + payload.action);
    }
    return route.fulfill({ json: s.snapshot });
  };
}
export async function launch({ w = 402, h = 874 } = {}) {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-SA', reducedMotion: 'no-preference' });
  return { browser, context };
}
export async function shot(page, folder, name, opts = {}) {
  await mkdir(`${OUT}/${folder}`, { recursive: true });
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.waitForTimeout(opts.wait ?? 900);
  await page.screenshot({ path: `${OUT}/${folder}/${name}.png`, animations: 'allow', ...(opts.fullPage ? { fullPage: true } : {}) });
  console.log('shot', folder + '/' + name);
}
