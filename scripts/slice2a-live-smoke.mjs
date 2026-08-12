import { mkdir, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const output = new URL('../output/slice2a-smoke/', import.meta.url);
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: process.env.ARDENT_HEADLESS === '1',
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--use-gl=angle', '--use-angle=metal'],
});
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') {
    errors.push(message.text());
    console.error(`[browser console] ${message.text()}`);
  }
});
page.on('pageerror', (error) => {
  errors.push(String(error));
  console.error(`[browser pageerror] ${String(error)}`);
});
await page.goto('http://127.0.0.1:5175/?play=1', { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.__ARDENT__?.getState().world.activeChunks.length === 25, null, { timeout: 60_000 });
await page.evaluate(() => window.__ARDENT__.startPlaying());
await page.waitForTimeout(600);

await page.evaluate(() => window.__ARDENT__.teleport(-20, -15));
await page.waitForFunction(() => {
  const data = window.__ARDENT__.getInstrumentation().streaming;
  return data.missingVisibleChunks === 0 && data.queuedChunks === 0;
}, null, { timeout: 60_000 });
await page.waitForTimeout(700);
await page.screenshot({ path: new URL('near-grounded.png', output).pathname });

await page.keyboard.press('KeyW');
await page.waitForTimeout(120);
await page.keyboard.down('Space');
await page.waitForFunction(() => ['Firing', 'Pulling', 'Landing'].includes(window.__ARDENT__.getState().action.state), null, { timeout: 4_000 });
await page.screenshot({ path: new URL('near-action.png', output).pathname });
await page.waitForFunction(() => ['Landing', 'Grounded'].includes(window.__ARDENT__.getState().action.state), null, { timeout: 4_000 });
await page.keyboard.up('Space');
const settleTrace = [];
for (let sampleIndex = 0; sampleIndex < 80; sampleIndex += 1) {
  const sample = await page.evaluate(() => {
    const state = window.__ARDENT__.getState();
    return {
      action: state.action.state,
      failure: state.action.latestFailure,
      recovery: state.action.recoveryTrigger ?? null,
      player: state.player,
    };
  });
  settleTrace.push(sample);
  if (sample.action === 'Grounded') break;
  await page.waitForTimeout(100);
}
if (settleTrace.at(-1)?.action !== 'Grounded') {
  throw new Error(`Grapple did not settle: ${JSON.stringify(settleTrace)}`);
}
await page.waitForTimeout(600);
await page.screenshot({ path: new URL('far-landed.png', output).pathname });

const state = await page.evaluate(() => window.__ARDENT__.getState());
const instrumentation = await page.evaluate(() => window.__ARDENT__.getInstrumentation());
const receipt = { state, instrumentation, errors, settleTrace };
await writeFile(new URL('receipt.json', output), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({
  action: state.action,
  player: state.player,
  active: state.world.activeChunks.length,
  queued: state.world.queuedChunks.length,
  errors,
  grappleReceipts: instrumentation.grapple,
  renderer: state.performance.renderer,
  scene: state.performance.scene,
}, null, 2));
await browser.close();
