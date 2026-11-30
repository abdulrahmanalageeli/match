import assert from 'node:assert/strict';
import { readFile, writeFile, stat } from 'node:fs/promises';
import { join, resolve, relative, dirname } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const weights = { native: 20, composition: 15, typography: 15, controls: 10, artwork: 10, usability: 10, brand: 10, responsive: 5, consistency: 5 };
const [command, ...args] = process.argv.slice(2);
const readJson = async file => JSON.parse(await readFile(file, 'utf8'));
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;').replaceAll('>', '&gt;');
const text = value => typeof value === 'string' && Boolean(value.trim());
const image = async file => {
  const bytes = await readFile(file);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file + ' must be a PNG');
};

async function pairs(before, after, output) {
  const left = new Map((await readJson(join(before, 'capture.json'))).records.map(record => [record.file, record]));
  const right = new Map((await readJson(join(after, 'capture.json'))).records.map(record => [record.file, record]));
  const names = [...new Set([...left.keys(), ...right.keys()])].sort();
  assert(names.length, 'No screenshots to compare');
  async function cell(dir, records, file) {
    if (!records.has(file)) return '<p>State absent in this capture</p>';
    const source = join(dir, file);
    await image(source);
    const url = relative(dirname(resolve(output)), source).replaceAll('\\', '/').split('/').map(encodeURIComponent).join('/');
    return `<img loading="lazy" alt="${escape(file)}" src="${escape(url)}">`;
  }
  const sections = await Promise.all(names.map(async file =>
    `<section><h2>${escape(file)}</h2><div>${await cell(before,left,file)}${await cell(after,right,file)}</div></section>`));
  await writeFile(output, '<!doctype html><html lang="en"><meta charset="utf-8"><title>Wudayn visual comparison</title><style>body{font:16px system-ui;margin:24px}section div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}img{max-width:100%;height:auto}</style><h1>Before (left) and after (right)</h1>'+sections.join('')+'</html>', { flag:'wx' });
}

async function validate(reportFile) {
  const report = await readJson(reportFile);
  const root = dirname(resolve(reportFile));
  assert(text(report.scope) && text(report.benchmark) && Array.isArray(report.iterations) && report.iterations.length);
  assert(Array.isArray(report.requiredStates) && report.requiredStates.length && report.requiredStates.every(text));
  assert(Array.isArray(report.requiredWidths) && report.requiredWidths.length && report.requiredWidths.every(Number.isSafeInteger));
  const baseline = await readJson(join(root, report.baseline, 'capture.json'));
  assert(baseline.records.length && text(report.baselineInspection));
  for (const record of baseline.records) await image(join(root, report.baseline, record.file));
  const ids = new Set();
  let accepted = false;
  for (const iteration of report.iterations) {
    const { id, directory, observations, review, scores, criticalDefects } = iteration;
    assert(text(id) && !ids.has(id) && text(directory), 'Every iteration needs a unique ID and directory');
    ids.add(id);
    assert(['weaknesses','changes','improvements','regressions'].every(key => text(observations?.[key])), 'Iteration history is incomplete');
    assert(text(review?.inspection) && text(review?.independence), 'Record actual inspection and review independence or limitation');
    const capture = await readJson(join(root, directory, 'capture.json'));
    assert(capture.records.length, 'Missing render records');
    for (const { file } of capture.records) await image(join(root, directory, file));
    const files = new Set(capture.records.map(record => record.file));
    let sum = 0, weight = 0, complete = true, floor = true;
    for (const [category, points] of Object.entries(weights)) {
      const rating = scores?.[category];
      assert(rating && text(rating.reason), 'Missing assessment for ' + category);
      if (rating.status === 'unverified') { complete = false; continue; }
      if (rating.status === 'not-applicable') continue;
      assert(Number.isFinite(rating.score) && rating.score >= 0 && rating.score <= 10, 'Invalid score for ' + category);
      assert(Array.isArray(rating.images) && rating.images.length && rating.images.every(file => files.has(file)), 'Score lacks valid image evidence for ' + category);
      weight += points; sum += rating.score * points; floor &&= rating.score >= 8.5;
    }
    assert(weight > 0 && Array.isArray(criticalDefects));
    const total = sum / weight;
    const coverage = report.requiredStates.every(state => report.requiredWidths.every(width =>
      capture.records.some(record => record.state === state && record.width === width)));
    const geometry = !capture.errors.length && capture.records.every(record =>
      record.overflow <= 1 && !record.clipped.length && !record.shifted.length);
    const checks = ['functional','accessibility'].every(key => iteration[key]?.status === 'pass' && text(iteration[key]?.evidence));
    const eligible = complete && floor && total >= 9 && !criticalDefects.length && coverage && geometry && checks;
    console.log(`${id}: ${total.toFixed(2)}/10 across ${weight}% of rubric; ${eligible ? 'eligible' : 'incomplete'}`);
    if (id === report.selected) accepted = eligible;
  }
  assert(ids.has(report.selected), 'Select the strongest valid iteration ID');
  if (!accepted) process.exitCode = 2;
}

function regress(tests) {
  assert(tests.length, 'Supply one or more test paths under iphone/tests or iphone/src');
  const iphone = fileURLToPath(new URL('../../../../iphone/', import.meta.url));
  for (const test of tests) {
    assert(/^(tests|src)\/[a-zA-Z0-9_/-]+\.(browser|test)\.mjs$/.test(test) && !test.split('/').includes('..'), 'Unsupported test path');
  }
  return Promise.all(tests.map(test => stat(join(iphone, test)))).then(() => {
    for (const test of tests) {
      const flags = ['--experimental-strip-types', '--experimental-vm-modules'];
      if (test.endsWith('.test.mjs')) flags.push('--test');
      const result = spawnSync(process.execPath, [...flags, test], { cwd: iphone, stdio: 'inherit' });
      if (result.error) throw result.error;
      if (result.status !== 0) { process.exitCode = result.status ?? 1; break; }
    }
  });
}

if (command === 'pair' && args.length === 3) await pairs(...args);
else if (command === 'validate' && args.length === 1) await validate(args[0]);
else if (command === 'regress') await regress(args);
else throw Error('Usage: evidence.mjs pair <before> <after> <new.html> | validate <report.json> | regress <test paths>');
