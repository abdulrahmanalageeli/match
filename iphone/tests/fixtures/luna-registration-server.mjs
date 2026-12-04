// Luna registration fixture server.
//
//   npm run luna:fixture              then open the printed address (also from a phone on the same Wi-Fi)
//   npm run luna:fixture -- --port 5310
//
// The real registration screens, opened at Luna's chapter for a fresh synthetic member, with
// everything external replaced locally: account, draft storage, SMS, portrait processing and Luna.
// The scripted Luna reads what is typed: she picks up work, marriage timing and when the family
// joins from the member's own words (quoting them), asks the next-step question once when no
// timing is given, then opens the questions. No AI provider, Supabase project or network is used.
//
// Page options: ?as=woman  (default man)   ?keep  (resume this tab's member instead of a fresh one)
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { confirmProfileChoices, initialInterviewDocument } from '../../api/_lib/interview.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const prompts = JSON.parse(readFileSync(resolve(root, 'src/interview/opening-prompts.json'), 'utf8'));

const cloud = `
  const account = () => JSON.parse(sessionStorage.getItem('qa-account') || 'null');
  export const cloudSelected = true, cloudConnection = {url:location.origin,key:'local-only'}, phoneOtpEnabled = false;
  // The access token is the synthetic member's id, so each tab talks to its own Luna.
  export const cloud = {auth: {getSession: async () => ({data:{session:{user:{id:account()?.id},access_token:account()?.id}}})}};
  export class CloudError extends Error {}
  export async function cloudSessionId() { return account()?.id; }
  export async function callRpc(name, {command, payload}, owner) {
    if (name !== 'marriage_onboarding_draft' || owner !== account()?.id) throw Error('Unexpected fixture RPC ' + name);
    if (command === 'load') return JSON.parse(sessionStorage.getItem('qa-draft') || 'null');
    if (command === 'save') sessionStorage.setItem('qa-draft', JSON.stringify(payload));
    if (command === 'delete') sessionStorage.removeItem('qa-draft');
    return {saved:true};
  }
  export function createRecoveryClient() {return cloud}
  export function cloudLogout() {}
  export function cloudRequest() {throw Error('The Luna fixture makes no external requests')}
  export {cloudRequest as resendSignupConfirmation,cloudRequest as sendPhoneOtp,cloudRequest as verifyPhoneOtp};
`;
const portrait = `
  export async function stageOnboardingPortrait(draft, gender, consent) {
    if (!consent || !draft) throw Error('Missing consent or portrait');
    return {...draft, staged:{id:'synthetic-photo',status:'ready',portrait:{id:'synthetic-photo',path:'local-only',blur:draft.blur,revealPolicy:draft.revealPolicy}}};
  }
  export async function retryStagedPortrait(draft) {return {...draft,staged:{...draft.staged,status:'verified'}}}
  export async function requestPortraitModeration(draft) {return {...draft,staged:{...draft.staged,status:'moderation'}}}
  export async function resumeStagedPortrait() {return null}
  export async function finalizeStagedPortrait(draft) {return draft.staged.portrait}
  export async function discardStagedPortrait() {}
`;

// What the scripted Luna can hear, each mapped to a real catalog value.
const listening = [
  { fieldId: 'profession', cues: [
    [/طب|طبيب|ممرض|صيدل|أسنان/, 'الطب والرعاية الصحية'], [/هندس|معمار/, 'الهندسة والعمارة'], [/برمج|تقني|مطور|حاسب/, 'التقنية والبرمجة'],
    [/معلم|تدريس|تعليم|مدرس/, 'التعليم والتدريب'], [/محاسب|مالي|بنك/, 'المال والمحاسبة'], [/محام|قانون/, 'القانون والاستشارات'],
    [/تسويق|إعلام/, 'التسويق والإعلام'], [/تصميم|فن/, 'التصميم والفنون'], [/طالب|طالبة|أدرس/, 'طالب / طالبة'], [/مشروع|تجارة|ريادة/, 'أعمال حرة وريادة أعمال']] },
  { fieldId: 'marriageBasics.marriageTimeline', cues: [
    [/ثلاث(ة)?\s*(إلى|الى|-|–)\s*ست|٣\s*(إلى|-|–)\s*٦|3\s*(-|–|إلى)\s*6/, 'three_to_six_months'], [/ست(ة)?\s*(إلى|الى|-|–)\s*(اثن|١٢|12)|نهاية السنة/, 'six_to_twelve_months'],
    [/قريب|خلال (شهر|شهرين|ثلاث)|أقرب وقت/, 'within_3_months'], [/سنة|سنتين|عام/, 'over_a_year'], [/ما أستعجل|حسب التوافق|لا أستعجل/, 'when_ready']] },
  { fieldId: 'familyPreference', cues: [
    [/الأهل[^.،]*(البداية|أول)|(البداية|أول)[^.،]*الأهل/, 'من البداية'], [/الأهل[^.،]*بعد|بعد[^.،]*الأهل/, 'بعد التعارف الأول']] },
];
const sentences = text => text.split(/(?<=[.،؛!؟\n])\s*/).map(part => part.trim()).filter(Boolean);
function heard(turns) {
  const found = new Map();
  for (const turn of turns) for (const sentence of sentences(turn.answer)) for (const { fieldId, cues } of listening) {
    if (found.has(fieldId)) continue;
    const cue = cues.find(([pattern]) => pattern.test(sentence));
    if (cue) found.set(fieldId, { fieldId, value: cue[1], quote: sentence.replace(/[.،؛!؟]+$/, ''), turnId: turn.id });
  }
  return [...found.values()];
}

function luna() {
  const sessions = new Map();
  const wait = ms => new Promise(done => setTimeout(done, ms));
  return async (token, p) => {
    let snapshot = sessions.get(token) ?? { document: null, revision: 0 };
    if (p.action === 'start') snapshot = { revision: 1, document: initialInterviewDocument(true) };
    else if (p.action === 'draft' && snapshot.document) snapshot.document.draftAnswer = p.answer;
    else if (p.action === 'answer' && snapshot.document) {
      const doc = snapshot.document;
      const turns = [...doc.turns, { id: doc.turns.length ? 'next-step' : 'opening', topic: 'intent', question: doc.currentQuestion.text, answer: p.answer, skipped: false }];
      const facts = heard(turns);
      await wait(1400); // long enough to see Luna read
      if (turns.length === 1 && !facts.some(fact => fact.fieldId === 'marriageBasics.marriageTimeline')) {
        const echo = facts.find(fact => fact.fieldId === 'familyPreference') ? 'واضح إن إشراك الأهل يهمّك.' : 'شكرًا، وصلتني الصورة.';
        snapshot = { ...snapshot, revision: snapshot.revision + 1, document: { ...doc, lastMode: 'luna', draftAnswer: '', turns,
          currentQuestion: { topic: 'intent', text: echo + ' ' + prompts.nextStep, suggestions: [] } } };
      } else {
        const profileProposals = facts.map(({ fieldId, value, quote, turnId }) => ({ id: 'profile:' + fieldId, fieldId, values: [value], mode: null,
          exclude: false, evidence: [{ turnId, quote }], summary: quote, needsClarification: false }));
        snapshot = { revision: snapshot.revision + 1, carryForwardIds: [], coverage: { answered: 0, required: 47 }, document: { ...doc, profileProposals,
          status: 'review', currentQuestion: null, lastMode: 'luna', pendingAnalysis: false, draftAnswer: '', turns } };
      }
    } else if (p.action === 'structuredConfirm' && snapshot.document) {
      const confirmed = p.choices.map(choice => {
        const [kind, fieldId, side] = choice.id.split(':');
        return { ...choice, kind, fieldId, side, summary: '', evidence: [], needsClarification: false };
      });
      const doc = p.profileChoices?.length ? confirmProfileChoices(snapshot.document, p.profileChoices) : snapshot.document;
      snapshot = { revision: snapshot.revision + 1, structuredConfirmation: true, coverage: { answered: confirmed.length, required: confirmed.length },
        document: { ...doc, status: 'confirmed', confirmed } };
    } else if (p.action !== 'load' && p.action !== 'draft') {
      return { status: 400, json: { error: 'The Luna fixture does not script "' + p.action + '"' } };
    }
    sessions.set(token, snapshot);
    return { status: 200, json: snapshot };
  };
}

export async function createLunaFixtureServer({ port = 5310, host = '0.0.0.0', cacheDir = 'node_modules/.vite-luna-fixture' } = {}) {
  const transport = luna();
  const body = req => new Promise((done, fail) => { let text = ''; req.on('data', chunk => { text += chunk; }); req.on('end', () => done(text)); req.on('error', fail); });
  return createServer({ root, configFile: resolve(root, 'vite.config.ts'), cacheDir: resolve(root, cacheDir), server: { host, port, strictPort: true },
    optimizeDeps: { entries: [], include: ['react', 'react-dom/client', 'react/jsx-runtime', 'lucide-react', '@capacitor/core', 'react-native-reanimated', 'react-native-worklets'] },
    plugins: [{ name: 'luna-registration-fixture', enforce: 'pre', load(id) {
      const file = id.replaceAll('\\', '/');
      if (file.endsWith('/src/cloud.ts')) return cloud;
      if (file.endsWith('/src/photos/stagedPortrait.ts')) return portrait;
      if (file.endsWith('/src/auth/SignupSms.tsx')) return "export async function confirmSignupSms(){return {phoneProof:'synthetic-proof',deviceId:'test-device'}}";
      if (file.endsWith('/src/motion/SkiaSurface.tsx')) return "import {createElement} from 'react';export function SkiaSurface({fallback}){return createElement('div',{'aria-hidden':true},fallback)}";
    }, configureServer(dev) {
      dev.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://fixture');
        if (url.pathname === '/api/interview' && req.method === 'POST') {
          const token = String(req.headers.authorization ?? '').replace(/^Bearer\s+/, '') || 'anonymous';
          const { status, json } = await transport(token, JSON.parse(await body(req) || '{}'));
          res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(json));
          return;
        }
        if (url.pathname === '/' || url.pathname === '/luna') {
          res.setHeader('Content-Type', 'text/html');
          res.end(await dev.transformIndexHtml(url.pathname, '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Luna registration fixture</title><div id="root"></div><script type="module" src="/tests/fixtures/luna-registration-qa.tsx"></script></html>'));
          return;
        }
        next();
      });
    } }] });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const at = process.argv.indexOf('--port');
  const server = await createLunaFixtureServer({ port: at > 0 ? Number(process.argv[at + 1]) : 5310 });
  await server.listen();
  const urls = [...server.resolvedUrls.local, ...server.resolvedUrls.network];
  console.log('\nLuna registration fixture (scripted Luna, nothing leaves this machine):');
  for (const url of urls) console.log('  ' + url + '   (' + url + '?as=woman)');
  console.log('\nEach load is a fresh member at Luna\'s moon. Add ?keep to resume the same member.\n');
}
