const { chromium } = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path');
const { pathToFileURL } = require('url');
const root = path.resolve(__dirname, '..'),
  dir = process.argv[2];
const local = process.env.LAB_URL || pathToFileURL(path.join(root, 'index.html')).href;
(async () => {
  const browser = await chromium.launch({ headless: true, args: ['--disable-gpu'] });
  try {
    const p = await browser.newPage({
      viewport: { width: 1366, height: 768 },
      offline: local.startsWith('file:'),
      reducedMotion: 'reduce',
    });
    const errors = [];
    p.on('pageerror', (e) => {
      errors.push(e.message);
      console.log('PAGE', e.message.slice(0, 160));
    });
    p.on('console', (m) => {
      if (m.type() === 'error') {
        errors.push(m.text().slice(0, 150));
        console.log(m.text().slice(0, 150));
      }
    });
    p.on('request', (r) => {
      if (/^https?:/.test(r.url()) && new URL(r.url()).origin !== new URL(local).origin)
        errors.push(r.url());
    });
    p.setDefaultTimeout(12000);
    const el = (s) => p.locator(s),
      nav = (i) => el('nav button').nth(i).click();
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click();
    const metric = (n) => el('.probes button').nth(n).click();
    const method = (i) => el('.chead .option:first-child button').nth(i).click();
    async function capture(name) {
      await p.mouse.move(1, 1);
      const credit = el('.mast .groupCredit');
      assert.equal(await credit.textContent(), 'By Group12');
      assert.equal(await credit.locator('em').innerText(), 'By');
      assert.equal(
        await credit.locator('em').evaluate((e) => getComputedStyle(e).color),
        'rgb(204, 40, 40)',
      );
      assert.equal(await credit.locator('svg').count(), 0);
      await p.evaluate(() =>
        Promise.all([document.fonts.ready, ...Array.from(document.images, (img) => img.decode())]),
      );
      const info = await p.evaluate(() => [
        document.documentElement.scrollWidth,
        innerWidth,
        document.documentElement.scrollHeight,
        innerHeight,
      ]);
      console.log(name, info.join('/'));
      if (info[0] > info[1] + 1) errors.push(name + ' width');
      if (info[1] >= 1366 && info[2] > info[3] + 1 && !name.includes('modal'))
        errors.push(name + ' height');
      if (dir) await p.screenshot({ path: path.join(dir, name + '.png'), fullPage: true });
    }
    async function choose(id) {
      await el('.queryphoto').click();
      await el('.cselector input').fill(String(id));
      assert.equal(await el('.cphotos button').count(), 1);
      await el('.cphotos button').first().click();
      assert.match(await el('.caption').innerText(), new RegExp('test / ' + id + '$'));
    }
    const start = Date.now();
    await p.goto(local, { timeout: 90000 });
    await el('.cscene').waitFor();
    console.log('Load ms', Date.now() - start);
    await capture('query');
    for (const part of ['metrics', 'nearD', 'offsets', 'ranks', 'scans'])
      await import('../data/' + part + '.js');
    const { pool, getTruth, prefix, PC, cn } = await import('../src/ivf.js');
    const { probes } = await import('../src/presentation.js');
    const checks = (() => {
      let stats = [];
      for (let m = 0; m < 3; m++)
        for (let n of probes) {
          let hits = 0,
            total = 0;
          for (let q = 0; q < 10000; q++) {
            let gt = getTruth(q);
            for (let id of prefix(q, m, n)) if (gt.includes(id)) hits++;
            for (let i = 0; i < n; i++) total += PC.counts[m][pool[m].scan[q * 50 + i]];
          }
          stats.push([m, n, hits / 100000, total / 10000]);
        }
      return { stats, classes: cn.length };
    })();
    assert.equal(checks.classes, 100);
    assert.equal(
      await p.evaluate(() => globalThis.IVF.photos.filter((s) => s.startsWith('UklG')).length),
      60000,
    );
    const read = (name) =>
      fs
        .readFileSync(path.join(__dirname, 'fixtures', name + '.csv'), 'utf8')
        .trim()
        .split(/\r?\n/)
        .slice(1)
        .map((s) => s.split(','));
    const demo = read('query_demo_results');
    for (const [m, n, r, avg] of checks.stats) {
      const row = read('scan_statistics').find(
        (a) => a[0] === ['kmeans', 'emeans_revival', 'emeans_no_revival'][m] && +a[1] === n,
      );
      assert.equal(r, +row[2]);
      assert.equal(avg, +row[4]);
    }
    console.log('Validated 150000 embedded results against recall & candidate totals');
    await el('.queryphoto').click();
    await capture('modal-selector');
    await el('.cselector input').fill('海豹');
    assert.match(await el('.cselector').innerText(), /1 \/ 6/);
    await p.keyboard.press('Escape');
    await choose(0);
    for (let i = 0; i < 3; i++) {
      await method(i);
      for (let j = 0; j < 5; j++) {
        await metric(j);
        const ids = await el('.cranks .rank:first-child .code:visible').allTextContents();
        const expected = demo.slice(i * 50 + j * 10, i * 50 + j * 10 + 5).map((a) => '#' + a[4]);
        assert.deepEqual(ids, expected);
      }
    }
    await choose(168);
    await metric(0);
    assert.equal(await el('.cranks .rank:first-child .code:visible').count(), 1);
    await btn('完整 Top 10');
    assert.equal(await el('dialog .top .result').count(), 11);
    await p.keyboard.press('Escape');
    await el('.cranks .result').first().click();
    await btn('查看所在桶');
    assert.equal(await el('.cmembers button').count(), 1);
    await el('.cbar input').fill('999');
    await el('.cbar form button').click();
    assert.match(await el('.cbrowse article:nth-child(2) h2').innerText(), /#999/);
    await method(0);
    await metric(4);
    await btn('← 返回检索');
    await choose(9999);
    await p.keyboard.press('ArrowLeft');
    assert.match(await el('.readings').innerText(), /49 \/ 50/);
    await el('.cplay .primary').click();
    await el('.cplay .primary').click();
    await choose(2);
    await method(1);
    await metric(2);
    await btn('查看桶内图像');
    await capture('bucket');
    await nav(4);
    await capture('recall');
    await btn('平均候选数');
    await capture('work');
    await btn('五档明细');
    assert.equal(await el('.raw tbody tr').count(), 15);
    await el('.raw tbody tr').nth(3).click();
    await el('button.crow').nth(2).click();
    assert.match(await el('.caption').innerText(), /test \/ 2/);
    assert.match(await el('.readings').innerText(), /5 \/ 5/);
    await nav(1);
    await capture('training');
    assert.equal(await el('.abstat strong').innerText(), '49.03×');
    await btn('用时');
    assert.ok(
      await el('.abchart polyline').evaluateAll((lines) =>
        lines.every((l) =>
          Array.from(l.points).every((p) => p.x >= 79 && p.x <= 805 && p.y >= 25 && p.y <= 283),
        ),
      ),
    );
    await btn('逐轮记录');
    assert.equal(await el('.raw tbody tr').count(), 26);
    await el('.raw tbody tr').first().click();
    await el('.abtabs button').nth(1).click();
    assert.match(await el('.abtitle').innerText(), /减少/);
    await el('.abtabs button').nth(2).click();
    assert.equal(await el('button.abtrial').count(), 8);
    await nav(0);
    await p.keyboard.press('ArrowRight');
    await nav(2);
    await btn('第 5 批');
    await nav(3);
    await btn('读图指南');
    await p.keyboard.press('Escape');
    for (let [width, height] of [
      [1920, 1080],
      [390, 844],
      [1024, 768],
    ]) {
      await p.setViewportSize({ width, height });
      await nav(3);
      await capture(width + '-query');
      await btn('查看桶内图像');
      await capture(width + '-bucket');
      await nav(4);
      await capture(width + '-recall');
    }
    assert.deepEqual(errors, []);
    console.log(
      'PASS: offline lookup, 3 indices, 5 probes, albums, charts, 4 sizes, training and simulation regression.',
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
