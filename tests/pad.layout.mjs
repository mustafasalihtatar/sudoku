/**
 * Rakam tuş takımı yerleşim testi (gerçek tarayıcı): `npm run test:layout`.
 * Bitmiş rakam tuşları diğerleriyle aynı boyut ve şekilde, ızgara 3x3 olmalı.
 * `--shots` ile ekran görüntülerini .shots/ altına yazar.
 */
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const shots = process.argv.includes('--shots');

// Geçerli bir çözüm; her durumda bazı hücreler boşaltılır.
const solution = Array.from({ length: 81 }, (_, i) => {
  const r = Math.floor(i / 9);
  return ((r * 3 + Math.floor(r / 3) + (i % 9)) % 9) + 1;
});
const states = { normal: [], bitmis: [2, 5, 9] };

function save(done) {
  const puzzle = solution.slice();
  for (let d = 1; d <= 9; d++) {
    if (!done.includes(d)) puzzle[solution.indexOf(d)] = 0;
  }
  const game = {
    puzzle,
    solution,
    values: puzzle,
    notes: new Array(81).fill(0),
    difficulty: 'kolay',
    daily: null,
    seed: 1,
    elapsedMs: 0,
    hints: 0,
    finished: false,
  };
  return JSON.stringify({ version: 1, game, settings: { errors: 'conflicts' }, best: {} });
}

const server = await createServer({ logLevel: 'error', server: { port: 0 } });
let browser;
const failures = [];
try {
  await server.listen();
  browser = await chromium.launch();
  for (const [width, height] of [
    [390, 844],
    [768, 1024],
    [1900, 1000],
  ]) {
    for (const [name, done] of Object.entries(states)) {
      const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
      await page.addInitScript((raw) => localStorage.setItem('sudoku-v1', raw), save(done));
      await page.goto(server.resolvedUrls.local[0]);
      await page.locator('.key').nth(8).waitFor();
      await page.evaluate(() => document.fonts.ready);
      if (shots) await page.screenshot({ path: `.shots/pad-${width}-${name}.png`, fullPage: true });

      const keys = await page.locator('.key').evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            digit: Number(el.dataset.digit),
            x: Math.round(r.x),
            y: Math.round(r.y),
            size: `${Math.round(r.width)}x${Math.round(r.height)}`,
            radius: getComputedStyle(el).borderRadius,
            disabled: el.disabled,
          };
        }),
      );
      try {
        assert.equal(new Set(keys.map((k) => k.size)).size, 1, `boyutlar: ${keys.map((k) => k.size)}`);
        assert.equal(new Set(keys.map((k) => k.radius)).size, 1, `köşeler: ${keys.map((k) => k.radius)}`);
        const xs = [...new Set(keys.map((k) => k.x))].sort((a, b) => a - b);
        const ys = [...new Set(keys.map((k) => k.y))].sort((a, b) => a - b);
        assert.deepEqual(
          keys.map((k) => ys.indexOf(k.y) * 3 + xs.indexOf(k.x) + 1),
          [1, 2, 3, 4, 5, 6, 7, 8, 9],
          '3x3 ızgarada 1-9 sırası',
        );
        assert.deepEqual(
          keys.filter((k) => k.disabled).map((k) => k.digit),
          done,
          'yalnızca bitmiş rakamlar tıklanamaz',
        );
        console.log(`ok   ${width}px ${name} (${keys[0].size})`);
      } catch (e) {
        failures.push(`${width}px ${name}`);
        console.log(`HATA ${width}px ${name}: ${e.message.split('\n')[0]}`);
      }
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await server.close();
}
if (failures.length) process.exit(1);
