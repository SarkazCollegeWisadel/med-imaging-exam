/* Present the original test cards one round at a time. Source renderers and answer keys stay in place. */
document.addEventListener('DOMContentLoaded', () => {
  const byId = id => document.getElementById(id);
  const page = document.body.dataset.deskPage;
  const paper = byId('source-paper');
  const stage = byId('flow-stage');
  const drawer = byId('filter-drawer');
  const dock = byId('flow-dock');
  const auto = byId('pref-auto-advance');
  const historyKey = 'study-desk:source-flow:v3:' + page;
  const points = new Map();
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(historyKey)) || {}; } catch {}
  saved.wrong ||= {};
  auto.checked = saved.auto === true;

  function persist() {
    try { localStorage.setItem(historyKey, JSON.stringify(saved)); } catch {}
  }

  const node = (tag, content, cls) => {
    const el = document.createElement(tag);
    if (content) el.textContent = content;
    if (cls) el.className = cls;
    return el;
  };
  function button(label, action, cls) {
    const el = node('button', label, cls);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
  }
  const read = (el, selector) => el.querySelector(selector)?.textContent.trim() || '';

  function clonePart(part) {
    const cloned = part.cloneNode(true);
    cloned.removeAttribute('id');
    for (const el of cloned.querySelectorAll('[id]')) el.removeAttribute('id');
    return cloned;
  }

  function option(el, keySelector) {
    const key = read(el, keySelector);
    const label = clonePart(el);
    label.querySelector(keySelector)?.remove();
    return { el, key, text: label.textContent.trim().replace(/^[.．]\s*/, '') };
  }

  const adapters = {
    'epi-quiz'() {
      const originals = new Map(DATA.map(q => [
        ['q', q.exam.slice(-3), q.no].join('-'), q
      ]));
      return [...paper.querySelectorAll('#list .card')].map(el => {
        const q = originals.get(el.id);
        return {
          el, id: el.id, stem: read(el, '.q'), source: read(el, '.hd .tag'),
          options: [...el.querySelectorAll('.opt')].map(opt => option(opt, '.k')),
          key: q?.answer || '', multi: q?.type === '多选题', reveal: '.show'
        };
      });
    },
    'premed-quiz'() {
      const originals = new Map(DATA.map(q => [String(q.no), q]));
      return [...paper.querySelectorAll('#list .card')].map(el => {
        const no = read(el, '.hd span:nth-child(2)').match(/\d+/)?.[0];
        const q = originals.get(no);
        return {
          el, id: no, stem: read(el, '.q'), source: read(el, '.hd span:nth-child(2)'),
          options: [...el.querySelectorAll('.opt')].map(opt => option(opt, '.k')),
          key: q?.type === '填空题' ? '' : q?.answer || '', multi: q?.type === '多选题',
          reveal: '.show'
        };
      });
    },
    'pharm'() {
      const originals = new Map(DATA.cards.map(q => [q.id, q]));
      return [...paper.querySelectorAll('#list .card')].map(el => {
        const q = originals.get(el.dataset.id);
        return {
          el, id: q.id, stem: read(el, '.stem'), source: read(el, '.src'),
          options: [...el.querySelectorAll('.opt')].map(opt => option(opt, '.lb')),
          key: q.graded && q.kind === 'single' ? q.ans : '', reveal: '.act-show',
          record: key => el.querySelector('.opt[data-lb="' + key + '"]')?.click(),
          priorWrong: () => state[q.id]?.mark === 'no'
            || Boolean(q.graded && q.kind === 'single' && state[q.id]?.pick && state[q.id].pick !== q.ans),
        };
      });
    },
    'pharm-mock'() {
      const make = (el, id, key, reveal) => ({
        el, id, stem: read(el, '.st'), source: read(el, '.qh') || 'B1 配伍题',
        options: [...el.querySelectorAll('.opt')].map(opt => option(opt, '.lb')),
        key, reveal,
        record: pick => el.querySelector('.opt[data-lb="' + pick + '"]')?.click(),
        priorWrong: () => Boolean(key && st[id]?.pick && st[id].pick !== key),
      });
      const single = [...paper.querySelectorAll('#single > .q')]
        .map((el, i) => make(el, 's' + i, D.single[i].ans, '.show'));
      const fill = [...paper.querySelectorAll('#fill > .q')]
        .map((el, i) => make(el, 'f' + i, '', '.y'));
      const b1 = [...paper.querySelectorAll('#b1 .b1q')].map(el => ({
        ...make(el, el.dataset.id, '', '.bs'),
        context: el.parentElement.querySelector('.b1lead')
      }));
      const cases = [...paper.querySelectorAll('#cases > .q')].map((el, i) => ({
        ...make(el, 'c' + i, '', '.cs'),
        stem: [read(el, '.st'), el.querySelector('.st').nextElementSibling.textContent.trim()].join('\n'),
        draft: el.querySelector('textarea')
      }));
      const essays = [...paper.querySelectorAll('#essays > .essay')].map((el, i) => ({
        ...make(el, 'e' + i, '', '.es'),
        draft: el.querySelector('textarea')
      }));
      return [...single, ...fill, ...b1, ...cases, ...essays];
    },
    'imaging-exam'() {
      const onlyFilm = document.body.classList.contains('only-film');
      return [...paper.querySelectorAll('main .card')].filter(el => !onlyFilm || el.querySelector('.imgs img'))
        .filter(el => !el.hidden).map(el => {
          const key = read(el, '.ansline b');
          const no = read(el, '.no');
          return {
            el, id: el.id, stem: read(el, 'header h3'), source: '原卷 ' + no,
            options: [...el.querySelectorAll('.opts li')].map(opt => option(opt, 'b')),
            key, notes: '.ansline, .note, .imgs',
            record: choice => el.querySelector('[data-choice="' + choice + '"]')?.click(),
            priorWrong: () => {
              const picked = el.querySelector('.practice-pick')?.dataset.choice;
              return Boolean(picked && picked !== key);
            },
          };
        });
    }
  };

  function collect() {
    return adapters[page]().filter(card => card.id && (card.stem || card.options.length)).map(card => {
      const keys = String(card.key || '').match(/[A-Z]/g) || [];
      card.keys = keys.length && keys.every(key => card.options.some(opt => opt.key === key))
        && (card.multi || keys.length === 1) ? new Set(keys) : null;
      points.set(card.id, card);
      return card;
    });
  }

  let mode = 'flow';
  let view = 'all';
  let round;
  let timer;
  const stopAuto = () => clearTimeout(timer);
  const wrong = card => saved.wrong[card.id] ?? card.priorWrong?.() ?? false;
  const history = () => [...points.values()].filter(wrong);
  const closeMenu = () => {
    const menu = document.querySelector('[data-desk-popover]');
    menu.hidden = true;
    document.querySelector('[data-desk-menu-toggle]').setAttribute('aria-expanded', 'false');
  };

  function openFilters(open) {
    drawer.hidden = !open;
    byId('filter-toggle').setAttribute('aria-expanded', String(open));
  }

  function start(source, from = 0) {
    stopAuto();
    const size = byId('flow-size').value === 'all' ? source.length : 10;
    round = { cards: source.slice(from, from + size), cursor: 0, entries: new Map(), done: false, submitted: false };
    render();
  }

  function step(delta) {
    stopAuto();
    if (round.cursor + delta < 0) return;
    if (round.cursor + delta >= round.cards.length) round.done = true;
    else round.cursor += delta;
    render();
  }

  function entry(card) {
    if (!round.entries.has(card.id)) round.entries.set(card.id, { choices: new Set(), outcome: '' });
    return round.entries.get(card.id);
  }

  function check(card) {
    const result = entry(card);
    if (!card.keys || !result.choices.size || result.outcome) return;
    const right = result.choices.size === card.keys.size && [...result.choices].every(key => card.keys.has(key));
    result.outcome = right ? 'right' : 'wrong';
    if (card.options.length && card.keys.size === 1 && !card.multi) card.record?.([...result.choices][0]);
    saved.wrong[card.id] = !right || result.marked === true;
    persist();
  }

  function select(card, key) {
    const result = entry(card);
    if (result.outcome || round.submitted) return;
    if (card.multi) {
      if (result.choices.has(key)) result.choices.delete(key);
      else result.choices.add(key);
    } else {
      result.choices = new Set([key]);
      if (mode === 'flow') check(card);
    }
    renderAnswer(card);
  }

  function renderAnswer(card) {
    const firstKey = document.activeElement?.dataset.flowOption;
    const activeCard = document.activeElement?.closest('.flow-card')?.dataset.sourceCard;
    render();
    if (activeCard && activeCard === card.id) {
      if (entry(card).outcome && mode === 'flow') byId('dock-next').focus({ preventScroll: true });
      else if (firstKey) {
        const prompt = [...stage.querySelectorAll('.flow-card')].find(el => el.dataset.sourceCard === activeCard);
        prompt?.querySelector('[data-flow-option="' + firstKey + '"]')?.focus({ preventScroll: true });
      }
    }
    if (mode === 'flow' && entry(card).outcome === 'right' && auto.checked) timer = setTimeout(() => step(1), 950);
  }

  function notes(card, outcome) {
    const box = node('div', '', 'flow-explain ' + ({right:'is-ok', wrong:'is-miss'}[outcome] || 'is-note'));
    const title = {right:'与来源答案一致', wrong:'与来源答案不同，已加入回练'}[outcome] || '参考要点';
    box.append(node('div', title, 'flow-explain-title'));
    const ans = card.el.querySelector('.ans');
    if (card.reveal && ans && (!ans.childNodes.length || (outcome === 'note' && !ans.classList.contains('on') && !ans.classList.contains('visible')))) {
      // Only invoke the native reveal when there is something to initialize or record.
      if (!ans.childNodes.length || card.reveal === '.y') card.el.querySelector(card.reveal)?.click();
    }
    if (card.notes) for (const part of card.el.querySelectorAll(card.notes)) {
      const copy = clonePart(part);
      if (part.classList.contains('imgs')) copy.classList.add('panel', 'lightbox');
      box.append(copy);
    }
    if (ans) for (const part of ans.childNodes) box.append(part.cloneNode(true));
    return box;
  }

  function prompt(card) {
    const result = entry(card);
    const outcome = result.outcome || (round.submitted ? 'note' : '');
    const el = node('article', '', 'flow-card');
    el.dataset.sourceCard = card.id;
    if (mode === 'flow') el.dataset.studyCardActive = '';
    const top = node('div', '', 'flow-card-top');
    top.append(node('span', card.source, 'flow-source-chip'));
    const type = node('span', card.keys ? (card.multi ? '多选题' : '单选题') : '参考核对', 'desk-tag');
    type.dataset.kind = card.keys ? 'quiz' : 'recall';
    top.append(type);
    el.append(top);
    if (card.context) el.append(clonePart(card.context));
    const title = node('h2', card.stem, 'flow-stem');
    title.style.whiteSpace = 'pre-line';
    el.append(title);
    if (card.draft && !outcome) {
      const draft = clonePart(card.draft);
      draft.value = card.draft.value;
      draft.addEventListener('input', () => {
        card.draft.value = draft.value;
        card.draft.dispatchEvent(new Event('input'));
      });
      el.append(draft);
    }

    if (card.options.length) {
      const opts = node('div', '', 'flow-options');
      for (const {key, text} of card.options) {
        const opt = button('', () => select(card, key), 'flow-opt');
        opt.dataset.flowOption = key;
        opt.append(node('span', key, 'flow-opt-key'), node('span', text));
        opt.disabled = Boolean(outcome || !card.keys);
        if (outcome && card.keys?.has(key)) opt.classList.add('is-correct');
        else if (result.choices.has(key)) opt.classList.add(outcome ? 'is-miss' : 'is-picked');
        if (!opt.disabled) opt.setAttribute('aria-pressed', String(result.choices.has(key)));
        opts.append(opt);
      }
      el.append(opts);
    }
    if (!outcome && mode === 'flow') {
      const actions = node('div', '', 'flow-summary-actions');
      if (!card.keys) actions.append(button('翻开参考要点', () => {
        result.outcome = 'note';
        renderAnswer(card);
      }, 'primary'));
      if (card.keys && card.multi) {
        const confirm = button('核对作答', () => { check(card); renderAnswer(card); }, 'primary');
        confirm.disabled = !result.choices.size;
        actions.append(confirm);
      }
      if (actions.childElementCount) el.append(actions);
    }
    if (outcome) el.append(notes(card, outcome));
    return el;
  }

  function summary() {
    const panel = node('article', '', 'flow-summary');
    if (!round.cards.length) {
      panel.append(node('h2', '这个范围暂时没有题'), button('打开筛选', () => openFilters(true)));
      return panel;
    }
    const gradable = round.cards.filter(card => card.keys && entry(card).outcome);
    const score = gradable.filter(card => entry(card).outcome === 'right').length;
    if (gradable.length) {
      const ring = node('div', String(score), 'flow-summary-ring');
      ring.append(node('small', ' / ' + gradable.length));
      panel.append(ring);
    }
    const retry = round.cards.filter(card => entry(card).outcome === 'wrong' || entry(card).marked);
    const completed = round.cards.filter(card => entry(card).outcome).length;
    panel.append(node('h2', '本轮小结'), node('p', `完成 ${completed} 题 · 待回练 ${retry.length} 题 · 跳过 ${round.cards.length - completed} 题`));
    const actions = node('div', '', 'flow-summary-actions');
    if (retry.length) actions.append(button('趁热重练错题', () => start(retry), 'primary'));
    actions.append(button('再来下一轮 10 题 →', () => {
      const source = view === 'wrong' ? history() : collect();
      const next = source.findIndex(card => card.id === round.cards.at(-1)?.id) + 1;
      byId('flow-size').value = '10';
      start(source, next < source.length ? next : 0);
    }, retry.length ? '' : 'primary'));
    actions.append(button('切整卷看全部解析', () => { round.submitted = true; setMode('paper'); }));
    panel.append(actions);
    return panel;
  }

  function render() {
    const card = round.cards[round.cursor];
    const paperMode = mode === 'paper';
    byId('flow-counter').textContent = paperMode ? `整卷模拟 · ${round.cards.length} 题`
      : !card || round.done ? '本轮小结' : `第 ${round.cursor + 1} / ${round.cards.length} 题`;
    byId('flow-progress-fill').style.width = card ? (round.done ? 100 : round.cursor * 100 / round.cards.length) + '%' : '0%';
    byId('filter-summary').textContent = (view === 'wrong' ? '历史错题' : '当前范围') + ' · ' + (byId('flow-size').value === 'all' ? '全部' : '10 题');
    byId('menu-wrong-count').textContent = history().length + ' 题';
    dock.hidden = mode !== 'flow' || !card || round.done;
    if (mode === 'source') return;
    const fragment = document.createDocumentFragment();
    if (paperMode && round.cards.length) {
      for (const item of round.cards) fragment.append(prompt(item));
      if (!round.submitted) fragment.append(button('交卷并核对', () => {
        round.cards.forEach(check);
        round.submitted = true;
        render();
      }, 'primary'));
      else fragment.append(summary());
    } else if (!card || round.done) {
      fragment.append(summary());
    } else {
      const result = entry(card);
      const last = round.cursor + 1 === round.cards.length;
      const unsure = byId('dock-unsure');
      const next = byId('dock-next');
      byId('dock-prev').disabled = round.cursor === 0;
      const marked = result.marked ?? wrong(card);
      unsure.setAttribute('aria-pressed', String(marked));
      unsure.textContent = marked ? '✓ 已标复习' : result.outcome === 'right' ? '有点蒙 · 记错题' : '标待复习';
      unsure.onclick = () => {
        stopAuto();
        result.marked = !marked;
        saved.wrong[card.id] = !marked || result.outcome === 'wrong';
        persist();
        render();
      };
      next.textContent = result.outcome ? (last ? '看本轮小结 →' : '下一题 →') : (last ? '结束本轮' : '先跳过 ›');
      next.classList.toggle('is-primary', Boolean(result.outcome));
      fragment.append(prompt(card));
    }
    stage.replaceChildren(fragment);
  }

  function setMode(next) {
    stopAuto();
    mode = next;
    paper.hidden = next !== 'source';
    stage.hidden = next === 'source';
    byId('flow-progress-wrap').hidden = next === 'source';
    openFilters(next === 'source');
    for (const ctrl of document.querySelectorAll('[data-flow-mode]')) {
      ctrl.setAttribute('aria-pressed', String(ctrl.dataset.flowMode === mode));
    }
    closeMenu();
    render();
  }

  function openSourceAnchor() {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    if (!id) return;
    const target = byId(id);
    if (!target || !paper.contains(target)) return;
    setMode('source');
    requestAnimationFrame(() => target.scrollIntoView());
  }

  auto.addEventListener('change', () => { saved.auto = auto.checked; persist(); if (!auto.checked) stopAuto(); });
  byId('filter-toggle').onclick = () => openFilters(drawer.hidden);
  byId('flow-start').onclick = () => {
    view = 'all';
    start(collect());
    openFilters(mode === 'source');
  };
  byId('dock-prev').onclick = () => step(-1);
  byId('dock-next').onclick = () => step(1);
  byId('menu-wrong-btn').onclick = () => { view = 'wrong'; start(history()); setMode('flow'); };
  byId('menu-source-btn').onclick = () => setMode('source');
  for (const control of document.querySelectorAll('[data-flow-mode]')) {
    control.onclick = () => setMode(control.dataset.flowMode);
  }
  document.addEventListener('keydown', event => {
    if (mode !== 'flow' || !drawer.hidden || !document.querySelector('[data-desk-popover]').hidden
      || round.done || !round.cards.length || event.ctrlKey || event.metaKey || event.altKey
      || event.target.closest?.('input, textarea, select, button, a, summary, [contenteditable]')) return;
    const card = round.cards[round.cursor];
    const opt = card.options.find(({key}) => key === event.key.toUpperCase()) || card.options[Number(event.key) - 1];
    if (opt && card.keys && !entry(card).outcome) select(card, opt.key);
    else if (event.key === 'Enter' && card.multi && entry(card).choices.size && !entry(card).outcome) { check(card); renderAnswer(card); }
    else if (event.key === ' ' || event.key === 'Enter') step(1);
    else if (event.key === 'ArrowLeft') step(-1);
    else return;
    event.preventDefault();
  });

  start(collect());
  openSourceAnchor();
  window.addEventListener('hashchange', openSourceAnchor);
}, { once: true });
