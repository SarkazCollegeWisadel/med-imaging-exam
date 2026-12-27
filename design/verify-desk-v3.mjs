import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

const require = createRequire('D:/tool/ecg-vector-learning/github-backup/package.json');
const { chromium, webkit } = require('@playwright/test');

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/i, '$1')), '..');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'design', 'pages-manifest.json'), 'utf-8'));
const OUT = path.join(ROOT, '_qa_v3', 'v3.2');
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

// Layout assertions use the published snapshot. Boundary assertions advance the same page.
const snapshotDate = () => new Date('2026-12-20T12:00:00+08:00');

async function verifyDisclosures(page, base) {
  await page.clock.setFixedTime(snapshotDate());
  await page.goto(`${base}/learn/index.html`);
  const drawer = page.locator('.subject-drawer').first();
  const motion = open => drawer.evaluate((details, expectedOpen) => {
    details.querySelector('summary').click();
    return details.getAnimations().some(animation =>
      animation.effect.getTiming().duration === (expectedOpen ? 290 : 210));
  }, open);
  if (!await motion(true)) throw new Error('hub disclosure did not animate open');
  await page.waitForFunction(() => {
    const drawer = document.querySelector('.subject-drawer');
    return drawer.open && !drawer.style.height;
  });
  if (!await motion(false)) throw new Error('hub disclosure did not animate closed');
  await page.waitForFunction(() => !document.querySelector('.subject-drawer').open);
  // WebKit can report the new value before the page's existing MediaQueryList is notified.
  const motionEvent = await page.evaluateHandle(() => {
    const query = matchMedia('(prefers-reduced-motion: reduce)');
    const signal = { received: query.matches };
    query.addEventListener('change', e => { signal.received = e.matches; }, { once: true });
    return signal;
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(signal => signal.received, motionEvent, { timeout: 5000 });
  await motionEvent.dispose();
  const reduced = await drawer.evaluate(details => {
    details.querySelector('summary').click();
    return { open: details.open, height: details.style.height };
  });
  if (!reduced.open || reduced.height) throw new Error('hub disclosure ignored reduced motion');
  await page.emulateMedia({ reducedMotion: 'no-preference' });

  for (const kind of ['quiz', 'atlas', 'guide']) {
    await page.locator(`[data-kind-filter="${kind}"]`).click();
    const matched = await page.locator('.subject-drawer:not([hidden])').evaluateAll(
      (items, filter) => items.length > 0 && items.every(details => details.open
        && [...details.querySelectorAll('li:not([hidden])')].every(row => row.dataset.kind === filter)), kind);
    if (!matched) throw new Error(`hub did not unfold only the ${kind} matches`);
  }
  await page.locator('[data-kind-filter="all"]').click();
  await page.locator('#search').fill('预防医学');
  const visible = await page.locator('.subject-drawer:not([hidden]) h2').allTextContents();
  if (visible.join('|') !== '预防医学' || !await page.locator('.subject-drawer:not([hidden])').evaluate(el => el.open)) {
    throw new Error('hub search did not unfold the preventive medicine match');
  }
}

async function verifyTypedPathology(page, base) {
  const key = 'med-imaging-exam:patho-slices:v1';
  await page.addInitScript(storageKey => {
    localStorage.setItem(storageKey, JSON.stringify({
      pending: [], session: { queue: ['text-03', 'text-02'], done: 0, result: '', picked: '' }
    }));
  }, key);
  await page.goto(`${base}/patho/index.html`);
  const input = page.locator('#answer-input');
  const feedback = page.locator('#feedback');
  const expectResult = async result => {
    await page.locator(`#feedback[data-result="${result}"]`).waitFor({ timeout: 4000 });
  };
  await input.fill('成釉器（蕾状期）');
  await input.press('Enter');
  await expectResult('wrong');
  const compare = await feedback.locator('.answer-compare dd').allTextContents();
  if (compare.join('|') !== '成釉器（蕾状期）|成釉器（钟状期）') throw new Error('incorrect typed answer comparison');
  await page.keyboard.press('Enter');
  await input.fill('成 釉器(帽状期)　');
  await input.press('Enter');
  await expectResult('right');
  if (!(await feedback.textContent()).includes('标准写法：成釉器（帽状期）')) {
    throw new Error('normalized answer did not preserve official spelling');
  }
  await page.keyboard.press('Enter');
  await page.locator('.slice-picker-fold > summary').click();
  await page.locator('#answer-filter').fill('钟状期');
  const matches = await page.locator('#answer option[value]:not([value=""])').allTextContents();
  if (matches.join('|') !== '成釉器（钟状期）') throw new Error('candidate filtering returned the wrong slides');
  await page.locator('#answer').selectOption('03');
  if (await input.inputValue() !== '成釉器（钟状期）') throw new Error('candidate did not populate text answer');
  await input.press('Enter');
  await expectResult('right');
  await page.keyboard.press('Enter');
  const progress = await page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)), key);
  if (progress.pending.length || progress.session.queue.length || progress.session.done !== 2) {
    throw new Error('typed retry did not remove the recovered slide from the queue');
  }
}

const noHorizontalScroll = () => document.documentElement.scrollWidth <= window.innerWidth;

async function verifyDesktopHub(page, base, viewport) {
  await page.clock.setFixedTime(snapshotDate());
  const { width } = viewport;
  const desktop = width >= 1024;
  await page.goto(`${base}/learn/index.html`, { waitUntil: 'load' });
  const layout = await page.evaluate(() => {
    const board = document.getElementById('exam-board');
    const hub = document.querySelector('.hub-main');
    const items = [...document.querySelectorAll('#main-groups .subject-drawer')];
    const [first, second] = items.map(card => card.getBoundingClientRect());
    return {
      width: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      boardOpen: board.open,
      position: getComputedStyle(board).position,
      boardRight: board.getBoundingClientRect().right,
      boardBottom: board.getBoundingClientRect().bottom,
      hubLeft: hub.getBoundingClientRect().left,
      hubTop: hub.getBoundingClientRect().top,
      total: items.length,
      expanded: items.filter(card => card.open).length,
      cardRow: Math.abs(first.top - second.top) < 1 && second.left >= first.right,
    };
  });
  assert.equal(layout.width, width);
  assert.ok(layout.scrollWidth <= width, `horizontal scrolling at ${width}: ${layout.scrollWidth}`);
  assert.equal(layout.boardOpen, desktop, 'default disclosure state');
  assert.equal(layout.total, 5);
  assert.equal(layout.expanded, 0);
  assert.equal(layout.cardRow, width > 720, 'subject card columns');
  assert.equal(await page.locator('.exam-board-count').isVisible(), desktop, 'desktop-only event count');
  if (desktop) {
    assert.equal(layout.position, 'sticky');
    assert.ok(layout.boardRight < layout.hubLeft, 'schedule and subjects must be side-by-side');
    const topbarMax = await page.locator('.desk-topbar-inner').evaluate(el => getComputedStyle(el).maxWidth);
    assert.equal(topbarMax, '1160px');
    return;
  }
  assert.ok(layout.boardBottom <= layout.hubTop, 'schedule must precede the main column');
  assert.ok(await page.locator('#exam-next').isVisible(), 'next event summary missing');
  const animated = await page.locator('#exam-board').evaluate(board => {
    board.querySelector('summary').click();
    return board.open && board.getAnimations().some(animation => animation.effect.getTiming().duration === 290);
  });
  assert.ok(animated, 'tapping the summary must animate open');
  await page.waitForFunction(() => !document.getElementById('exam-board').style.height);
  assert.equal(await page.locator('#exam-upcoming > .exam-item:visible').count(), 5);
  assert.ok(await page.evaluate(noHorizontalScroll), 'open schedule caused horizontal scrolling');
}

async function verifyExamSchedule(page) {
  const entries = await page.locator('#exam-upcoming > .exam-item').evaluateAll(items => items.map(item => {
    const time = item.querySelector('.exam-time');
    return [item.id, item.querySelector('.exam-title').textContent, time.textContent, time.dateTime || '',
      item.dataset.end || '', [...item.querySelectorAll('a')].map(a => a.getAttribute('href'))];
  }));
  assert.deepEqual(entries, [
    ['dec26-x-exam', '习概期末考试', '12-22 周二 12:30–14:00', '2026-12-22T12:30:00+08:00', '2026-12-22T14:00:00+08:00', ['../xigai/rapid.html']],
    ['dec26-p-exam', '医学心理学期末考试', '12-25 周五 10:30–12:00', '2026-12-25T10:30:00+08:00', '2026-12-25T12:00:00+08:00', ['../psych/rapid.html']],
    ['dec26-y-exam', '预防医学期末考试', '12-29 周二 12:30–14:00', '2026-12-29T12:30:00+08:00', '2026-12-29T14:00:00+08:00', ['../premed/index.html#video']],
    ['oral-theory-exam', '口腔组织病理学理论期末', '2027-01-04 周一 08:30–10:30', '2027-01-04T08:30:00+08:00', '2027-01-04T10:30:00+08:00', ['../oral-finals/index.html', '../oral-finals/practice.html']],
    ['diag-exam', '诊断学期末考试（二类单选）', '2027-01-08 周五 08:30–10:30', '2027-01-08T08:30:00+08:00', '2027-01-08T10:30:00+08:00', ['../diagnostics-finals/outline.html', '../diagnostics-finals/practice.html']],
  ]);
  const drawers = page.locator('#main-groups .subject-drawer');
  assert.deepEqual(await drawers.locator('h2').allTextContents(),
    ['习概', '医学心理学', '预防医学', '口腔组织病理学', '诊断学与心电']);
  assert.deepEqual(await drawers.evaluateAll(nodes => nodes.map(n =>
    [...n.querySelectorAll('a[href$="/rapid.html"]')].map(a => a.getAttribute('href')))),
    [['../xigai/rapid.html'], ['../psych/rapid.html'], ['../premed/rapid.html'], [], []]);
  assert.equal(await drawers.locator('a[href="../premed/rapid.html?set=focus"]').count(), 1);
  assert.equal(await drawers.locator('a[href="../premed/index.html#video"]').count(), 1);
  assert.equal(await drawers.locator('a[href="../premed/index.html#teacher"]').count(), 1);
  for (const drawer of await drawers.all()) {
    assert.equal(await drawer.locator('.subj-hint').textContent(), (await drawer.locator('.resources li').count()) + ' 项');
  }
  const done = page.locator('#exam-done-fold');
  assert.equal(await done.evaluate(el => el.open), false);
  assert.deepEqual(await done.locator('.exam-item').evaluateAll(items => items.map(n => n.id)),
    ['ent-defense','patho-lab-exam','cet4','imaging-exam','epi-exam','skills-semi','pharm-exam','materials-exam']);
  assert.equal(await done.locator('#materials-exam .exam-title').getAttribute('href'), '../dental-materials/');
  assert.ok(!(await page.locator('meta[name=description]').getAttribute('content')).includes('与英语'));
  assert.equal(await done.locator('[data-end$="+08:00"] time[datetime$="+08:00"]').count(), 8);
  assert.equal(await done.locator('#patho-lab-exam .exam-time').textContent(), '12-14 周一 10:30–10:40');
  assert.equal(await done.locator('#imaging-exam .exam-time').textContent(), '12-09 周三 12:30–14:30');
  const results = await page.locator('#exam-board a[href]').evaluateAll(links =>
    Promise.all(links.map(async link => [link.getAttribute('href'), (await fetch(link.href)).status])));
  assert.equal(results.length, 14);
  assert.deepEqual(results.filter(([, status]) => status !== 200), [], 'broken exam links');
  const cases = [
    ['2026-12-19T12:00:00+08:00', '剩 3 天', 'soon', /12-22 习概/, '../xigai/rapid.html'],
    ['2026-12-21T20:00:00+08:00', '明天', 'soon', /习概 · 明天/, '../xigai/rapid.html'],
    ['2026-12-22T09:00:00+08:00', '今天 12:30', 'now', /习概 · 今天 12:30/, '../xigai/rapid.html'],
    ['2026-12-22T12:30:00+08:00', '进行中', 'now', /进行中.*习概.*14:00 结束/, '../xigai/rapid.html'],
    ['2026-12-22T13:59:59+08:00', '进行中', 'now', /进行中.*习概/, '../xigai/rapid.html'],
    ['2026-12-22T14:00:00+08:00', '已结束', 'past', /12-25 医学心理学/, '../psych/rapid.html'],
    ['2026-12-25T12:00:00+08:00', '已结束', 'past', /12-29 预防医学/, '../premed/index.html#video'],
    ['2026-12-29T14:00:00+08:00', '已结束', 'past', /01-04 口组病理论/, '../oral-finals/index.html'],
    ['2027-01-04T10:30:00+08:00', '已结束', 'past', /01-08 诊断学/, '../diagnostics-finals/outline.html'],
    ['2027-01-08T10:30:00+08:00', '已结束', 'past', /全部结束/, '#done-subjects-box'],
  ];
  const badge = page.locator('#dec26-x-exam .exam-countdown');
  for (const [time, label, urgency, next, target] of cases) {
    await page.clock.setFixedTime(new Date(time));
    await page.evaluate(() => window.dispatchEvent(new Event('pageshow')));
    assert.equal(await badge.textContent(), label);
    assert.equal(await badge.getAttribute('data-urgency'), urgency);
    assert.match(await page.locator('#exam-next').textContent(), next);
    assert.equal(await page.locator('#resume-link').getAttribute('href'), target);
    assert.equal(await page.locator('#video').isVisible(), target.endsWith('#video'));
    if (target.endsWith('#video')) {
      assert.equal(await page.locator('#v-options button:visible').count(), 5);
      assert.equal(await page.locator('#video a[href="../premed/rapid.html?set=focus"]').isVisible(), true);
    }
  }
}

async function verifyResponsiveWorkspaces(browser, ipadBrowser, base) {
  for (const [device, engine, width, height] of [
    ['laptop', browser, 1366, 768],
    ['desktop', browser, 1440, 900],
    ['ipad', ipadBrowser, 820, 1180],
    ['phone', browser, 390, 844],
  ]) {
    const ctx = await engine.newContext({
      viewport: { width, height },
      timezoneId: 'Asia/Shanghai',
      hasTouch: device === 'ipad' || device === 'phone',
      isMobile: device === 'phone',
    });
    try {
      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      await verifyDesktopHub(page, base, { width });
      if (device === 'laptop') {
        await verifyExamSchedule(page);
        console.log('PASS 考试顺序、倒计时与推荐 10 个时间状态、三科速刷隔离、已考完隔离及 14/14 链接');
        await page.setViewportSize({ width: 1023, height });
        await page.waitForFunction(() => !document.getElementById('exam-board').open);
        await page.setViewportSize({ width: 1024, height });
        await page.waitForFunction(() => document.getElementById('exam-board').open);
        assert.ok(await page.evaluate(noHorizontalScroll), 'horizontal scrolling at the desktop breakpoint');
        await page.setViewportSize({ width, height });
        for (const file of ['index.html', 'pharm/index.html', 'dental-materials/quiz.html', 'patho/index.html']) {
          const response = await page.goto(`${base}/${file}`, { waitUntil: 'load' });
          assert.equal(response.status(), 200, file);
          assert.ok(await page.evaluate(noHorizontalScroll), `horizontal scrolling on ${file} at ${width}`);
        }
      }
      assert.deepEqual(errors, [], `${device} console/runtime errors`);
      console.log(`PASS 工作台 ${width}×${height} 无横向滚动，近期安排布局与默认状态正确`);
    } finally {
      await ctx.close();
    }
  }
}

async function run() {
  const { pages: requested, skipScreenshots } = parseArgs();
  if (!skipScreenshots) fs.mkdirSync(OUT, { recursive: true });
  const targets = MANIFEST.med_imaging_exam.filter(p =>
    requested.length ? requested.includes(p.path) : p.v3_migrated
  );
  if (!targets.length) throw new Error('No matching target pages in pages-manifest.json');
  const companions = MANIFEST.companion_repos.map(repo => repo.repo).sort().join('|');
  if (companions !== 'deepseek-quick-drill|diagnostics-atlas|xinxiang-ecg-learning') {
    throw new Error('V3.2 manifest must list exactly the three companion medical repositories');
  }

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
          if (['learn/index.html','learn/december.html','supplement/index.html'].includes(meta.path))
            await page.clock.setFixedTime(snapshotDate());
          const resp = await page.goto(`${base}/${encodeURI(meta.path)}`, { waitUntil: 'networkidle' });
          if (!resp || resp.status() >= 400) errs.push(`HTTP ${resp?.status()}`);

          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
          if (overflow) errs.push('horizontal overflow');
          // The original imaging TOC and the desktop epidemiology TOC are navigation.
          // Require those exact initial states and keep every content disclosure closed.
          const openFolds = await page.locator('.desk-fold[open]').evaluateAll(folds => folds.map(fold => {
            if (!fold.querySelector('nav a[href^="#"]')) return 'content';
            if (fold.matches('.guide-toc > details')) return 'imaging-toc';
            if (fold.matches('#epi-outline')) return 'epi-toc';
            return 'content';
          }));
          const expectedFolds = meta.path === 'guide.html' ? ['imaging-toc']
            : meta.path === 'epi/index.html' && device === 'desktop' ? ['epi-toc'] : [];
          if (openFolds.join('|') !== expectedFolds.join('|')) {
            errs.push('unexpected initial disclosures: ' + openFolds.join('|'));
          }

          const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].flatMap(link => {
            const label = link.textContent.trim().replace(/^[‹←↩\s]+/u, '').trim();
            const hubLink = link.classList.contains('desk-back')
              || /^(?:返回|回到|回|前往)?\s*(?:帮学总入口|总入口|总学习台|学习台|主页)$/u.test(label);
            const href = link.getAttribute('href');
            if (!hubLink || (link.origin === location.origin && link.pathname === '/learn/index.html'
              && !/^([a-z]+:|\/)/i.test(href) && (!link.target || link.target === '_self'))) return [];
            return [`${label} → ${href}`];
          }));
          if (links.length) errs.push(`incorrect hub return links: ${links.join(', ')}`);

          if (meta.path === 'learn/index.html') {
            const hub = await page.evaluate(() => ({
              excluded: document.documentElement.innerHTML.includes('EforGla'),
              subjects: document.querySelectorAll('.subject-drawer').length,
              open: Boolean(document.querySelector('.subject-drawer[open], #archive-box[open], .archive-jar[open]')),
            }));
            if (hub.excluded || hub.subjects !== 5 || hub.open) errs.push('hub must start with five closed subjects and the closed archive');
          }
          if (meta.path === 'patho/index.html') {
            const input = page.locator('#answer-input[type="text"]');
            if (!await input.isVisible() || await page.locator('.slice-picker-fold[open]').count()) {
              errs.push('pathology must start with text input and closed candidate picker');
            }
          }

          // Contract 1: Non-imaging header must never contain 阅片工作台
          if (meta.subject !== '医学影像学') {
            const topText = await page.locator('.desk-topbar').innerText().catch(() => '');
            if (topText.includes('阅片工作台')) errs.push('non-imaging .desk-topbar contains 阅片工作台');
          }

          // Contract 2: No visible duplicate in-page nav.actions bar under .desk-topbar
          const dupNav = await page.locator('main nav.actions').evaluateAll(navGroups => {
            const destinations = new Set([...document.querySelectorAll('.desk-segment a, .desk-section-menu a')].map(a => a.href));
            return navGroups.filter(nav => {
              const links = [...nav.querySelectorAll('a[href]')];
              return nav.offsetParent !== null && links.length && links.every(link => destinations.has(link.href));
            }).length;
          });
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

          // Main-line quizzes use flow mode. Batch 3 archives keep their original practice logic.
          if (meta.archetype === 'flow-quiz' && !meta.archiveJar) {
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

    const targetPaths = new Set(targets.map(target => target.path));
    if (targetPaths.has('learn/index.html')) {
      try {
        await verifyResponsiveWorkspaces(browser, ipadBrowser, base);
      } catch (error) {
        failures.push(`DESKTOP & SCHEDULE: ${error.message}`);
      }
    }
    for (const [device, engine, viewport] of [
      ['desktop', browser, { width: 1440, height: 900 }],
      ['ipad', ipadBrowser, { width: 820, height: 1180 }]
    ]) {
      for (const [name, file, test] of [
        ['折叠动效及总入口筛选', 'learn/index.html', verifyDisclosures],
        ['切片打字判分及错题回队', 'patho/index.html', verifyTypedPathology],
      ]) {
        if (!targetPaths.has(file)) continue;
        const ctx = await engine.newContext({ viewport });
        try {
          await test(await ctx.newPage(), base);
          console.log(`PASS ${name} [${device}]`);
        } catch (error) {
          failures.push(`${name} [${device}]: ${error.message}`);
        } finally {
          await ctx.close();
        }
      }
    }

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
