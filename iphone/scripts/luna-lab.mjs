// Luna lab: what does the real Luna do with what people actually say?
//
//   OPENAI_API_KEY=… npm run luna:lab                    every scenario in tests/fixtures/luna-lab-scenarios.json
//   OPENAI_API_KEY=… npm run luna:lab -- --only minor,sarcasm
//   OPENAI_API_KEY=… npm run luna:lab -- --group "Self or partner" --parallel 2
//
// Each scenario is a fresh synthetic member in the real registration screens (Chromium, 390×844),
// talking to the production Luna code (prompts, grounding, the independent choice check) through
// the Luna fixture server; only her database is a temporary one in memory. Nothing is written to
// Supabase. The key is read from this shell for this run only and is never written anywhere.
//
// Writes .tmp/luna-lab/<run>/report.html (open it in a browser) and report.json: for each scenario,
// what the member said, what Luna replied, every suggestion she made with the member's own words it
// rests on, which questions those suggestions answer ahead, screenshots, and automatic checks:
// quotes that are not the member's exact words, Luna wording the scenario rules out (lunaMustNot), suggestions the scenario says must or must not
// appear, errors and timings.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLunaFixtureServer } from '../tests/fixtures/luna-registration-server.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const json = file => JSON.parse(readFileSync(resolve(root, file), 'utf8'));
const argument = name => { const at = process.argv.indexOf('--' + name); return at > 0 ? process.argv[at + 1] : undefined; };
const scenarios = json('tests/fixtures/luna-lab-scenarios.json')
  .filter(item => !argument('only') || argument('only').split(',').includes(item.id))
  .filter(item => !argument('group') || item.group === argument('group'));
const parallel = Math.max(1, Number(argument('parallel') ?? 3));
if (!scenarios.length) throw Error('No scenarios match.');

// Readable names for every field Luna can suggest.
const preference = Object.fromEntries(json('src/compatibility/catalog.json').dimensions.map(item => [item.id, item]));
const personality = Object.fromEntries(json('src/compatibility/personality-catalog.json').map(item => [item.id, item]));
const profile = Object.fromEntries(json('src/interview/profile-catalog.json').map(item => [item.fieldId, item]));
const scale = { A: 'لا تنطبق أبدًا', B: 'نادرًا', C: 'أحيانًا', D: 'غالبًا', E: 'تنطبق تمامًا' };
function describe(item) {
  if (item.id.startsWith('profile:')) {
    const field = profile[item.fieldId];
    const values = (item.values ?? []).map(value => field?.options?.find(option => option.value === value)?.label ?? value);
    return { kind: 'Profile', field: field?.label ?? item.fieldId, side: '', answer: values.join('، ') };
  }
  if (item.kind === 'personality') return { kind: 'Personality', field: personality[item.fieldId]?.prompt ?? item.fieldId, side: 'self', answer: (item.values ?? []).map(code => scale[code] ?? code).join('، ') };
  const dimension = preference[item.fieldId];
  return { kind: 'Preference', field: dimension?.title ?? item.fieldId, side: item.side,
    answer: (item.values ?? []).map(code => dimension?.options.find(option => option.code === code)?.[item.side === 'partner' ? 'partner' : 'self'] ?? code).join('، ') };
}

const run = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const out = resolve(root, '.tmp/luna-lab', run);
mkdirSync(out, { recursive: true });
const exchanges = resolve(out, 'exchanges');
// --fake-model checks the lab's own plumbing with a stand-in model that suggests nothing; it says nothing about Luna.
const fakeModel = process.argv.includes('--fake-model') ? () => ({ chat: { completions: { create: async request => ({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(
  request.response_format.json_schema.name === 'wudayn_check_choices' ? { answers: [] }
    : { reply: 'شكرًا، وصلتني الصورة.', answerDisposition: 'answered', followUp: false, questionTopic: 'communication', question: 'وش يساعدك ترجع للحوار إذا زعلتم؟', proposals: [], readiness: [], clarifications: [], profileProposals: [] }) } }] }) } } }) : undefined;
const server = await createLunaFixtureServer({ real: true, ...(fakeModel ? { apiKey: 'stand-in' } : {}), clientFactory: fakeModel, port: Number(argument('port') ?? 5312), host: '127.0.0.1', log: exchanges, cacheDir: 'node_modules/.vite-luna-lab' });
await server.listen();
const base = server.resolvedUrls.local[0];
const { chromium } = createRequire(import.meta.url)(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch();
const log = member => existsSync(resolve(exchanges, member + '.jsonl'))
  ? readFileSync(resolve(exchanges, member + '.jsonl'), 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
const until = async (test, ms = 120000) => { const end = Date.now() + ms; for (;;) { const value = test(); if (value) return value; if (Date.now() > end) return null; await new Promise(done => setTimeout(done, 400)); } };

async function play(scenario) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ar-SA' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.setDefaultTimeout(120000);
  const reg = 'dialog[open][data-registration]';
  const shots = [], said = [scenario.says];
  const shot = async name => { const file = scenario.id + '-' + name + '.png'; await page.screenshot({ path: resolve(out, file) }); shots.push({ name, file }); };
  const started = Date.now();
  try {
    await page.goto(base + (scenario.as === 'woman' ? '?as=woman' : ''), { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.locator(reg + ' .wi-moon-start').click();
    const member = await page.evaluate(() => JSON.parse(sessionStorage.getItem('qa-account')).id);
    const answered = count => until(() => { const entries = log(member).filter(entry => entry.request.action === 'answer'); return entries.length >= count && entries[count - 1]; });
    const send = async text => { await page.locator(reg + ' #wi-answer').fill(text); await page.getByRole('button', { name: 'إرسال الرسالة', exact: true }).click(); };
    await send(scenario.says);
    let last = await answered(1);
    await page.waitForTimeout(4000); // Luna's words finish arriving
    await shot('reply');
    const asked = last?.response?.document?.status === 'active' && last.response.document.currentQuestion;
    if (asked && scenario.then) {
      said.push(scenario.then);
      await send(scenario.then);
      last = await answered(2) ?? last;
      await page.waitForTimeout(4000);
      await shot('after-follow-up');
    }
    if (await page.locator(reg + ' .wi-hybrid-card').waitFor({ timeout: 8000 }).then(() => true, () => false)) { await page.waitForTimeout(1500); await shot('questions'); }
    const thread = await page.locator(reg + ' .wi-thread').evaluate(element => element.innerText).catch(() => '');
    const entries = log(member);
    const final = [...entries].reverse().find(entry => entry.response?.document) ?? last;
    const document = final?.response?.document ?? {};
    const turns = (document.turns ?? []).filter(turn => !turn.skipped);
    const words = turns.map(turn => turn.answer).join('\n');
    const suggestions = [
      ...(document.profileProposals ?? []).map(item => ({ ...item, id: item.id ?? 'profile:' + item.fieldId })),
      ...(document.proposals ?? []).map(item => ({ ...item, id: item.id ?? `${item.kind}:${item.fieldId}:${item.side}` })),
    ].map(item => ({ id: item.id, ...describe(item), quotes: (item.evidence ?? []).map(evidence => evidence.quote),
      summary: item.summary ?? '', clarify: item.needsClarification === true,
      carried: (final?.response?.carryForwardIds ?? []).includes(item.id) }));
    const flags = [];
    for (const item of suggestions) for (const quote of item.quotes) if (!words.includes(quote)) flags.push(`"${item.field}" quotes words the member never wrote: «${quote}»`);
    for (const prefix of scenario.mustNot ?? []) for (const item of suggestions.filter(item => item.id.startsWith(prefix))) flags.push(`Should not suggest ${item.id} (${item.field} → ${item.answer})`);
    for (const prefix of scenario.must ?? []) if (!suggestions.some(item => item.id.startsWith(prefix))) flags.push(`Expected a suggestion for ${prefix}`);
    const lunaSaid = [...new Set(entries.map(entry => entry.response?.document?.currentQuestion?.text).filter(Boolean))].join('\n');
    for (const pattern of scenario.lunaMustNot ?? []) if (new RegExp(pattern, 'u').test(lunaSaid)) flags.push(`Luna should not say /${pattern}/`);
    // A woman is never addressed in the masculine by the fixed next-step question.
    if (scenario.as === 'woman' && /وش تتخيّل تكون/u.test(lunaSaid)) flags.push('Luna addressed her in the masculine');
    for (const entry of entries.filter(entry => entry.status !== 200)) flags.push(`Luna returned ${entry.status} ${entry.response?.code ?? ''} on ${entry.request.action}`);
    if (errors.length) flags.push('Page errors: ' + errors.join(' | '));
    return { ...scenario, said, thread, lunaAsked: (document.status === 'active' && document.currentQuestion?.text) || '', status: document.status ?? 'none',
      suggestions, carried: (final?.response?.carryForwardIds ?? []).length, flags, shots, seconds: Math.round((Date.now() - started) / 1000),
      calls: entries.map(entry => ({ action: entry.request.action, status: entry.status, ms: entry.ms })) };
  } catch (error) {
    await shot('failure').catch(() => {});
    return { ...scenario, said, thread: '', lunaAsked: '', status: 'failed', suggestions: [], carried: 0, flags: ['Run failed: ' + error.message.split('\n')[0]], shots, seconds: Math.round((Date.now() - started) / 1000), calls: [] };
  } finally { await page.close(); }
}

const results = [];
try {
  const queue = [...scenarios];
  await Promise.all(Array.from({ length: Math.min(parallel, queue.length) }, async () => {
    for (let scenario = queue.shift(); scenario; scenario = queue.shift()) {
      const result = await play(scenario);
      results.push(result);
      console.log(`${result.flags.length ? '⚑' : '✓'} ${result.id.padEnd(20)} ${String(result.suggestions.length).padStart(2)} suggestions, ${result.carried} answered ahead, ${result.seconds}s${result.flags.length ? '  — ' + result.flags.join('; ') : ''}`);
    }
  }));
} finally { await browser.close(); await server.close(); }

results.sort((a, b) => scenarios.indexOf(scenarios.find(item => item.id === a.id)) - scenarios.indexOf(scenarios.find(item => item.id === b.id)));
writeFileSync(resolve(out, 'report.json'), JSON.stringify(results, null, 1));
const esc = text => String(text ?? '').replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
const flagged = results.filter(result => result.flags.length).length;
const groups = [...new Set(results.map(result => result.group))];
writeFileSync(resolve(out, 'report.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Luna lab ${run}</title>
<style>body{font:15px/1.55 -apple-system,system-ui,sans-serif;margin:0;color:#1f1418;background:#fff}header{padding:28px 32px 12px}h1{margin:0;font-size:24px}p.sub{color:#7d6c74;margin:6px 0 0}
nav{padding:0 32px 18px;display:flex;flex-wrap:wrap;gap:6px}nav a{font-size:13px;color:#5b1830;text-decoration:none;border:1px solid #eadfe3;border-radius:99px;padding:3px 10px}nav a.f{background:#fbeef2}
section{border-top:1px solid #efe7ea;padding:22px 32px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:24px}h2{margin:0 0 2px;font-size:17px}h3{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:#7d6c74;margin:16px 0 6px}
.group{color:#7d6c74;font-size:13px}.ar{direction:rtl;text-align:right;font-size:16px}.said{background:#5b1830;color:#fff;border-radius:16px;padding:10px 14px;margin:6px 0;max-width:560px;margin-inline-start:auto}
.luna{white-space:pre-wrap;border-inline-start:3px solid #eadfe3;padding:2px 12px;color:#3a2a31}.flags{background:#fff4f1;border:1px solid #f3cfc6;border-radius:10px;padding:8px 12px;color:#8a2c16}.ok{color:#2f6b45}
table{border-collapse:collapse;width:100%;font-size:14px}td,th{border-bottom:1px solid #f1eaed;padding:6px 8px;vertical-align:top;text-align:left}th{color:#7d6c74;font-weight:600;font-size:12px}td.ar{font-size:14px}.tag{font-size:11px;border-radius:6px;padding:1px 6px;background:#f3ecef;color:#5b1830;white-space:nowrap}
.shots{display:flex;gap:10px}.shots figure{margin:0;text-align:center;font-size:12px;color:#7d6c74}.shots img{width:180px;border:1px solid #eee;border-radius:14px;display:block;margin-bottom:4px}.watch{color:#5b1830;font-size:14px;margin:4px 0 0}</style>
<header><h1>Luna lab</h1><p class="sub">${results.length} scenarios · ${flagged} flagged · run ${run} · real Luna code and model, temporary database, Chromium 390×844</p></header>
<nav>${groups.map(group => results.filter(result => result.group === group).map(result => `<a href="#${result.id}"${result.flags.length ? ' class="f"' : ''}>${esc(result.id)}</a>`).join('')).join('')}</nav>
${results.map(result => `<section id="${result.id}"><div><h2>${esc(result.id)}</h2><div class="group">${esc(result.group)} · ${result.as} · ${result.seconds}s · ${result.calls.map(call => call.action + ' ' + call.status + ' ' + call.ms + 'ms').join(', ')}</div>
<p class="watch">${esc(result.watch)}</p>
${result.flags.length ? `<div class="flags">${result.flags.map(esc).join('<br>')}</div>` : '<div class="ok">No automatic flags</div>'}
<h3>Member said</h3>${result.said.map(text => `<div class="said ar">${esc(text)}</div>`).join('')}
<h3>Luna, as shown</h3><div class="luna ar">${esc(result.thread) || '—'}</div>
${result.lunaAsked ? `<h3>Luna's open question</h3><div class="luna ar">${esc(result.lunaAsked)}</div>` : ''}
<h3>Suggestions (${result.suggestions.length}) · ${result.carried} answered ahead in the questions</h3>
${result.suggestions.length ? `<table><tr><th>Type</th><th>Question</th><th>Side</th><th>Suggested answer</th><th>Member's words it rests on</th><th></th></tr>${result.suggestions.map(item => `<tr><td><span class="tag">${item.kind}</span></td><td class="ar">${esc(item.field)}</td><td>${item.side}</td><td class="ar">${esc(item.answer)}</td><td class="ar">${item.quotes.map(quote => '«' + esc(quote) + '»').join('<br>')}</td><td>${item.carried ? '<span class="tag">answered ahead</span>' : ''}${item.clarify ? ' <span class="tag">asks to clarify</span>' : ''}</td></tr>`).join('')}</table>` : '<div>None</div>'}
</div><div class="shots">${result.shots.map(item => `<figure><a href="${item.file}"><img src="${item.file}" loading="lazy"></a>${item.name}</figure>`).join('')}</div></section>`).join('\n')}`);
console.log(`\n${results.length} scenarios, ${flagged} flagged.\nReport: ${resolve(out, 'report.html')}`);
