import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('D:/tool/ecg-vector-learning/github-backup/package.json');
const { chromium, webkit } = require('@playwright/test');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1')), '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'design', 'pages-manifest.json'), 'utf-8'));
const OUT = path.join(ROOT, '_qa_v3');
const CHROME = 'C:/Users/Im1ssu/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe';
const WEBKIT = 'C:/Users/Im1ssu/AppData/Local/ms-playwright/webkit-2388/Playwright.exe';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp'
};

function parseArgs() {
  const pages = [];
  let skipScreenshots = false;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--page' && args[i + 1]) pages.push(args[++i]);
    if (args[i] === '--no-screenshots') skipScreenshots = true;
  }
  return { pages, skipScreenshots };
}

function startServer() {
  return new Promise(resolve => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split('?')[0]);
      let filePath = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) filePath = path.join(filePath, 'index.html');
      if (!fs.existsSync(filePath)) { res.writeHead(404); res.end('Not found'); return; }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

async function run() {
  const { pages: requested, skipScreenshots } = parseArgs();
  if (!skipScreenshots) fs.mkdirSync(OUT, { recursive: true });
  const targets = MANIFEST.med_imaging_exam.filter(p =>
    requested.length ? requested.includes(p.path) : p.v3_migrated
  );
  if (!targets.length) throw new Error('No matching target pages in pages-manifest.json');

  const { server, base } = await startServer();
  const browser = await chromium.launch({ executablePath: CHROME });
  const ipadBrowser = await webkit.launch({ executablePath: WEBKIT });
  const failures = [];
  const segmentSignatureBySubject = new Map();

  try {
    // 1. Per-page Desktop + iPad checks (Day + OLED)
    for (const meta of targets) {
      const slug = meta.path.replace(/[/.]/g, '_');
      for (const [device, engine, vp] of [
        ['desktop', browser, { width: 1440, height: 900 }],
        ['ipad', ipadBrowser, { width: 820, height: 1180 }]
      ]) {
        const ctx = await engine.newContext({ viewport: vp, colorScheme: 'light', hasTouch: device === 'ipad' });
        const page = await ctx.newPage();
        const errs = [];
        page.on('pageerror', e => errs.push(e.message));
        try {
          const resp = await page.goto(`${base}/${encodeURI(meta.path)}`, { waitUntil: 'networkidle' });
          if (!resp || resp.status() >= 400) errs.push(`HTTP ${resp?.status()}`);

          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
          if (overflow) errs.push('horizontal overflow');

          // Contract 1: Non-imaging header must never contain 阅片工作台
          if (meta.subject !== '医学影像学') {
            const topText = await page.locator('.desk-topbar').innerText().catch(() => '');
            if (topText.includes('阅片工作台')) errs.push('non-imaging .desk-topbar contains 阅片工作台');
          }

          // Contract 2: No visible duplicate in-page nav.actions bar under .desk-topbar
          const dupNav = await page.locator('main nav.actions').evaluateAll(els => els.filter(el => el.offsetParent !== null).length);
          if (dupNav > 0) errs.push('redundant visible in-page nav.actions duplicates .desk-topbar');

          // Contract 3: Intra-subject .desk-segment order & labels must stay identical across pages
          if (device === 'desktop' && meta.subject && meta.subject !== '总入口') {
            const segLabels = await page.locator('.desk-topbar-center .desk-segment > *').allInnerTexts().catch(() => []);
            const sig = segLabels.map(s => s.trim()).join('|');
            if (sig) {
              if (!segmentSignatureBySubject.has(meta.subject)) segmentSignatureBySubject.set(meta.subject, `${sig} (${meta.path})`);
              else {
                const expected = segmentSignatureBySubject.get(meta.subject).split(' (')[0];
                if (expected !== sig) errs.push(`segment mismatch for ${meta.subject}: got "${sig}", expected "${expected}"`);
              }
            }
          }

          // Contract 4: Every topbar link must resolve (HTTP 200)
          if (device === 'desktop') {
            const hrefs = await page.locator('.desk-topbar a[href]').evaluateAll(els => els.map(a => a.getAttribute('href')));
            for (const href of hrefs) {
              if (!href || href.startsWith('http') || href.startsWith('#')) continue;
              const targetUrl = new URL(href, page.url()).href;
              const check = await page.request.get(targetUrl);
              if (check.status() >= 400) errs.push(`broken topbar link ${href} -> HTTP ${check.status()}`);
            }
          }

          // Contract 5: Flow-quiz must show question immediately with auto-advance OFF
          if (meta.archetype === 'flow-quiz') {
            const stemVisible = await page.locator('.flow-stem').isVisible().catch(() => false);
            if (!stemVisible) errs.push('flow-quiz does not show first question immediately');
            const autoEl = page.locator('[data-flow-auto-advance]');
            if (await autoEl.count() && await autoEl.isChecked()) errs.push('auto-advance must default to OFF');
          }

          if (!skipScreenshots) await page.screenshot({ path: path.join(OUT, `${slug}_${device}_day.png`) });

          // Switch to OLED dark & verify zero pure-#000 background
          await page.evaluate(() => window.StudyDeskShell?.setTheme('dark'));
          await page.waitForTimeout(160);
          const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          if (darkBg === 'rgb(0, 0, 0)') errs.push('OLED dark background must not be pure rgb(0, 0, 0)');
          if (!skipScreenshots) await page.screenshot({ path: path.join(OUT, `${slug}_${device}_oled.png`) });
        } catch (e) {
          errs.push(e.message);
        } finally {
          await ctx.close();
        }
        if (errs.length) failures.push(`${meta.path} [${device}]: ${errs.join('; ')}`);
        else console.log(`PASS ${meta.path} [${device}]`);
      }
    }

    // 2. Real Cross-Page Click-Through Navigation & Theme Persistence Check
    const navCtx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
    const navPage = await navCtx.newPage();
    const navErrs = [];
    navPage.on('pageerror', e => navErrs.push(e.message));
    try {
      await navPage.goto(`${base}/learn/index.html`, { waitUntil: 'networkidle' });
      await navPage.click('[data-desk-theme-toggle]');
      await navPage.waitForTimeout(120);

      // Click through migrated subject flows and verify OLED theme persists seamlessly
      const hops = [
        ['dental-materials/index.html', '.desk-segment a'],
        ['oral-finals/index.html', '.desk-segment a'],
        ['psych/index.html', '.desk-segment a']
      ];
      for (const [startPath, segSelector] of hops) {
        if (!targets.some(t => t.path === startPath)) continue;
        await navPage.goto(`${base}/${encodeURI(startPath)}`, { waitUntil: 'networkidle' });
        const theme1 = await navPage.evaluate(() => document.documentElement.dataset.theme);
        if (theme1 !== 'dark') navErrs.push(`theme lost entering ${startPath}`);
        const firstSeg = navPage.locator(segSelector).first();
        if (await firstSeg.count()) {
          await Promise.all([navPage.waitForLoadState('networkidle'), firstSeg.click()]);
          const theme2 = await navPage.evaluate(() => document.documentElement.dataset.theme);
          if (theme2 !== 'dark') navErrs.push(`theme lost after segment click from ${startPath} -> ${navPage.url()}`);
        }
        // Click ‹ 总入口 back to hub
        await Promise.all([navPage.waitForLoadState('networkidle'), navPage.locator('.desk-back').click()]);
        const hubTheme = await navPage.evaluate(() => document.documentElement.dataset.theme);
        if (hubTheme !== 'dark') navErrs.push(`theme lost returning to hub from ${startPath}`);
      }
    } catch (e) {
      navErrs.push(e.message);
    } finally {
      await navCtx.close();
    }
    if (navErrs.length) failures.push(`CROSS-PAGE NAV: ${navErrs.join('; ')}`);
    else console.log('PASS CROSS-PAGE CLICK-THROUGH & OLED THEME PERSISTENCE');

    if (failures.length) {
      console.error('V3 VERIFY FAILED:\n' + failures.join('\n'));
      process.exit(1);
    }
    console.log(`ALL ${targets.length} TARGET PAGES + CROSS-PAGE NAV PASSED V3 VERIFY.`);
  } finally {
    await browser.close();
    await ipadBrowser.close();
    server.close();
  }
}

run().catch(e => { console.error(e); process.exit(1); });
