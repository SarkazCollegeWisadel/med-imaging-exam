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
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--page' && args[i + 1]) pages.push(args[++i]);
  }
  return pages;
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
  fs.mkdirSync(OUT, { recursive: true });
  const requested = parseArgs();
  const targets = MANIFEST.med_imaging_exam.filter(p =>
    requested.length ? requested.includes(p.path) : p.v3_migrated
  );
  if (!targets.length) throw new Error('No matching target pages in pages-manifest.json');

  const { server, base } = await startServer();
  const browser = await chromium.launch({ executablePath: CHROME });
  const ipadBrowser = await webkit.launch({ executablePath: WEBKIT });
  const failures = [];

  try {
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
          await page.goto(`${base}/${encodeURI(meta.path)}`, { waitUntil: 'networkidle' });
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
          if (overflow) errs.push('horizontal overflow');

          // Contract 1: Non-imaging header must never contain 阅片工作台
          if (meta.subject !== '医学影像学') {
            const topText = await page.locator('.desk-topbar').innerText().catch(() => '');
            if (topText.includes('阅片工作台')) errs.push('non-imaging .desk-topbar contains 阅片工作台');
          }

          // Contract 2: Flow-quiz must show question immediately with filter drawer hidden & auto-advance OFF
          if (meta.archetype === 'flow-quiz') {
            const stemVisible = await page.locator('.flow-stem').isVisible().catch(() => false);
            if (!stemVisible) errs.push('flow-quiz does not show first question immediately');
            const autoEl = page.locator('[data-flow-auto-advance]');
            if (await autoEl.count() && await autoEl.isChecked()) errs.push('auto-advance must default to OFF');
          }

          // Daylight screenshot
          await page.screenshot({ path: path.join(OUT, `${slug}_${device}_day.png`) });

          // Switch to OLED dark & verify zero pure-#000 smearing background
          await page.evaluate(() => window.StudyDeskShell?.setTheme('dark'));
          await page.waitForTimeout(180);
          const darkBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
          if (darkBg === 'rgb(0, 0, 0)') errs.push('OLED dark background must not be pure rgb(0, 0, 0)');
          await page.screenshot({ path: path.join(OUT, `${slug}_${device}_oled.png`) });
        } catch (e) {
          errs.push(e.message);
        } finally {
          await ctx.close();
        }
        if (errs.length) failures.push(`${meta.path} [${device}]: ${errs.join('; ')}`);
        else console.log(`PASS ${meta.path} [${device}]`);
      }
    }
    if (failures.length) {
      console.error('V3 VERIFY FAILED:\n' + failures.join('\n'));
      process.exit(1);
    }
    console.log(`ALL ${targets.length} TARGET PAGES PASSED V3 VERIFY. Screenshots saved in _qa_v3/ (do not commit _qa_v3/).`);
  } finally {
    await browser.close();
    await ipadBrowser.close();
    server.close();
  }
}

run().catch(e => { console.error(e); process.exit(1); });
