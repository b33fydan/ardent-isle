import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.ARDENT_URL ?? 'http://127.0.0.1:5175/?play=1';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(String(error)));

try {
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => JSON.parse(window.render_game_to_text()).mode === 'exploring', null, { timeout: 30_000 });
  const state = async () => JSON.parse(await page.evaluate(() => window.render_game_to_text()));
  const before = await state();

  for (let index = 0; index < 80; index += 1) {
    await page.keyboard.press('KeyW', { delay: 4 });
    await page.waitForTimeout(56);
  }
  await page.waitForTimeout(300);
  const afterTaps = await state();
  const tapDistance = Math.hypot(
    afterTaps.player.worldX - before.player.worldX,
    afterTaps.player.worldZ - before.player.worldZ,
  );
  assert.ok(tapDistance > 6, `rapid taps moved only ${tapDistance.toFixed(2)} world units`);

  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(5_000);
  await page.keyboard.up('ArrowRight');
  await page.waitForTimeout(300);
  const afterHold = await state();
  assert.ok(
    afterHold.world.crossedBoundaries - before.world.crossedBoundaries >= 2,
    `expected two chunk crossings, observed ${afterHold.world.crossedBoundaries - before.world.crossedBoundaries}`,
  );
  assert.equal(afterHold.world.continuityFailures.length, 0);
  assert.equal(errors.length, 0, errors.join('\n'));
  process.stdout.write(`${JSON.stringify({ before: before.player, afterTaps: afterTaps.player, afterHold: afterHold.player, crossings: afterHold.world.crossedBoundaries, continuityFailures: afterHold.world.continuityFailures })}\n`);
} finally {
  await browser.close();
}
