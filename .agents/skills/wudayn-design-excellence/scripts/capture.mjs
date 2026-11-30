// Run a local fixture against the real app implementation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const [scenarioPath, outputPath] = process.argv.slice(2);
assert(scenarioPath && outputPath, 'Usage: node capture.mjs <scenario.mjs> <new-iteration-directory>');
const scenarioFile = resolve(scenarioPath);
const { default: scenario } = await import(pathToFileURL(scenarioFile).href);
const base = new URL(scenario.base);
assert(['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname) && base.protocol === 'http:', 'Use a local fixture');
const require = createRequire(scenarioFile);
const { chromium } = require(process.env.NISFAYN_PLAYWRIGHT_MODULE || 'playwright');
const output = resolve(outputPath);
await mkdir(dirname(output), { recursive: true });
await mkdir(output);
const browser = await chromium.launch({ channel: 'chrome' });
const records = [];
const errors = [];
try {
  for (const [width, height] of scenario.viewports ?? [[320, 568], [375, 667], [390, 844], [430, 932]]) {
    for (const state of scenario.states) {
      assert(/^[a-z0-9-]+$/.test(state.id), 'Use a kebab-case state ID');
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, locale: 'ar-SA', reducedMotion: state.reducedMotion ?? 'reduce' });
      try {
        const target = new URL(state.route, base);
        assert.equal(target.origin, base.origin);
        await page.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort());
        page.on('pageerror', error => errors.push({ state: state.id, width, message: error.message }));
        if (state.init) await page.addInitScript(state.init);
        const response = await page.goto(target.href);
        assert(response?.ok(), 'Fixture failed to load');
        await state.prepare?.(page);
        await page.locator(state.ready).first().waitFor({ timeout: 15_000 });
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.allSettled([...document.images].filter(img => img.getBoundingClientRect().height && img.currentSrc).map(img => img.decode()));
        });
        const measure = () => page.evaluate(({ required, anchors }) => {
          const visible = visualViewport;
          const bottom = (visible?.offsetTop ?? 0) + (visible?.height ?? innerHeight);
          const bounds = selector => {
            const el = document.querySelector(selector);
            if (!el) return null;
            const { x, y, width, height, top, right, bottom } = el.getBoundingClientRect();
            return { x, y, width, height, top, right, bottom };
          };
          return {
            overflow: Math.max(0, document.documentElement.scrollWidth - innerWidth),
            clipped: required.filter(selector => {
              const box = bounds(selector);
              return !box || box.width <= 0 || box.height <= 0 || box.x < -1 || box.right > innerWidth + 1 || box.top < (visible?.offsetTop ?? 0) - 1 || box.bottom > bottom + 1;
            }),
            anchors: Object.fromEntries(anchors.map(selector => [selector, bounds(selector)])),
          };
        }, { required: state.required ?? [], anchors: state.anchors ?? [] });
        const first = await measure();
        await delay(state.stabilityMs ?? 300);
        const last = await measure();
        const shifted = Object.keys(first.anchors).filter(key => {
          const a = first.anchors[key], b = last.anchors[key];
          return !a || !b || ['x', 'y', 'width', 'height'].some(property => Math.abs(a[property] - b[property]) > 1);
        });
        const file = `${state.id}-${width}x${height}.png`;
        await page.screenshot({ path: resolve(output, file), animations: state.animations ?? 'disabled' });
        records.push({ file, state: state.id, width, height, overflow: Math.max(first.overflow, last.overflow), clipped: [...new Set([...first.clipped, ...last.clipped])], shifted });
      } finally {
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(resolve(output, 'capture.json'), JSON.stringify({ records, errors }, null, 2));
}
if (errors.length || records.some(record => record.overflow > 1 || record.clipped.length || record.shifted.length)) process.exitCode = 1;
