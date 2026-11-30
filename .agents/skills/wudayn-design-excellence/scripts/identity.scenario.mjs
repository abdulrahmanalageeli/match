const route = '/tests/fixtures/registration-qa.html?registration&assessment=current&chapter=identity';
const ready = '.wd-name-screen [data-field="firstName"]';
const primary = '.nf-intake-actions button[type="submit"]';
const state = (id, prepare, checks = {}) => ({
  id, route, ready, prepare, required: [primary], anchors: [primary, ready], ...checks,
});
export default {
  base: process.env.WUDAYN_PREVIEW_URL || 'http://127.0.0.1:5173',
  states: [
    state('name-empty'),
    state('name-filled', async page => {
      await page.getByLabel('الاسم الأول', { exact: true }).fill('سارة');
      await page.getByLabel('اسم العائلة', { exact: true }).fill('الناصر');
      await page.locator(ready).blur();
    }),
    state('name-validation', async page => {
      await page.locator(primary).click();
      await page.locator('#wd-slide-error').waitFor();
    }),
    state('name-large-type', async page => {
      await page.evaluate(() => { document.documentElement.dataset.nfText = 'large'; });
    }),
    state('name-keyboard-simulated', async page => {
      await page.locator(ready).fill('سارة');
      await page.evaluate(() => {
        Object.defineProperty(visualViewport, 'height', { value: Math.round(innerHeight * .58) });
        visualViewport.dispatchEvent(new Event('resize'));
      });
      await page.waitForSelector('[data-nf-keyboard-form]');
    }, { required: [ready, primary] }),
  ],
};
