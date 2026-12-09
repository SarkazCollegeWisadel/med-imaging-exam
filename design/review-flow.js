/* Present the existing review cards without changing their grading or storage. */
(() => {
  const byId = id => document.getElementById(id);
  const node = (tag, text = '', className = '') => {
    const element = document.createElement(tag);
    element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const button = (label, action, className) => {
    const element = node('button', label, className);
    element.type = 'button';
    element.onclick = action;
    return element;
  };

  const paper = byId('flow-paper');
  const stage = byId('flow-stage');
  const dock = byId('flow-dock');
  const filter = byId('filter');
  const groupFilter = byId('flow-group');
  const size = byId('flow-size');
  const scopeFilters = [...document.querySelectorAll('select[data-flow-scope]')];
  const groupNodes = [...paper.querySelectorAll('details.group')];
  const groups = groupNodes.map((element, index) => ({
    element,
    key: String(index),
    title: element.querySelector('summary').firstChild.textContent.trim(),
  }));
  const cards = groups.flatMap(group => [...group.element.querySelectorAll('.question')].map(element => ({
    element,
    group,
    stem: element.querySelector('h3').textContent,
    sharedCase: element.querySelector('[data-shared-case]')?.textContent,
    tag: element.querySelector('.tag, small')?.textContent || group.title,
    mark: element.querySelector('[data-mark]'),
    grade: element.querySelector('[data-grade]'),
    multiple: Boolean(element.querySelector('.choices input[type="checkbox"]')),
    reply: element.querySelector('.reply'),
    solution: element.querySelector('.solution'),
    options: [...element.querySelectorAll('.choices input')].map(input => ({
      input,
      label: input.parentElement.textContent.trim().replace(/^[A-E][.．]\s*/, ''),
    })),
  })));
  const autoSwitch = byId('pref-auto-advance');
  const prefKey = 'study-desk:review-flow:v3:' + document.body.dataset.course;
  let mode = 'flow';
  let round;
  let autoTimer;
  try {
    autoSwitch.checked = localStorage.getItem(prefKey) === 'auto';
  } catch {}

  for (const group of groups) groupFilter.add(new Option(group.title, group.key));

  const marked = card => card.mark.getAttribute('aria-pressed') === 'true';
  const matchesScope = (control, card) => {
    if (control.value === 'all') return true;
    const values = control.selectedOptions[0]?.dataset.flowValues?.split(/\s+/) ?? [control.value];
    return values.includes(card.element.dataset[control.dataset.flowScope]);
  };
  const resetScopes = () => {
    for (const control of scopeFilters) control.value = 'all';
  };
  const scope = () => cards.filter(card => (
    (groupFilter.value === 'all' || card.group.key === groupFilter.value)
    && (filter.value !== 'again' || marked(card))
    && (filter.value !== 'check' || card.element.dataset.check)
    && scopeFilters.every(control => matchesScope(control, card))
  ));
  const current = () => round.cards[round.cursor];
  const stopAuto = () => clearTimeout(autoTimer);

  function updateFilter() {
    const groupName = groups.find(group => group.key === groupFilter.value)?.title || '全部题目';
    const scopeName = filter.value === 'all' ? groupName : filter.selectedOptions[0].textContent;
    const selectedScopes = scopeFilters.filter(control => control.value !== 'all')
      .map(control => control.selectedOptions[0].dataset.short ?? control.selectedOptions[0].textContent);
    byId('filter-summary').textContent = [scopeName, ...selectedScopes, size.value === 'all' ? '全部' : size.value + ' 题'].join(' · ');
    byId('menu-wrong-count').textContent = `${cards.filter(marked).length} 题`;
    byId('count').textContent = `${scope().length} 题`;
  }

  function toggleDrawer(force) {
    const drawer = byId('filter-drawer');
    const open = force ?? drawer.hidden;
    drawer.hidden = !open;
    byId('filter-toggle').setAttribute('aria-expanded', String(open));
  }

  function closeMenu() {
    byId('page-popover').hidden = true;
    document.querySelector('[data-desk-menu-toggle]').setAttribute('aria-expanded', 'false');
  }

  function start(selected = scope(), from = 0) {
    const limit = size.value === 'all' ? selected.length : Number(size.value);
    const list = selected.slice(from, from + limit);
    round = { cards: list, cursor: 0, from, results: new Map(), unsure: new Set(), done: false, paperSubmitted: false };
    for (const card of list) {
      for (const { input } of card.options) {
        input.checked = false;
        input.disabled = false;
      }
      if (card.reply) card.reply.textContent = '';
      if (card.solution) card.solution.open = false;
    }
    byId('flow-paper-result').textContent = '';
    render();
  }

  function toggleMark(card) {
    stopAuto();
    card.mark.click();
    if (marked(card)) round.unsure.add(card);
    else round.unsure.delete(card);
    render();
  }

  function verifyChoice(card) {
    if (!card.grade || !card.options.some(({ input }) => input.checked)) return;
    card.grade.click();
    const reply = card.reply.textContent;
    const outcome = {
      '与来源答案一致': 'right',
      '与来源答案不同，已加入回练': 'wrong',
      '请对照下方原资料提示自评': 'note',
    }[reply] || 'note';
    round.results.set(card, outcome);
  }

  function submitChoice(card) {
    if (!card.grade || round.results.has(card)) return;
    verifyChoice(card);
    render();
    if (round.results.get(card) === 'right' && autoSwitch.checked) {
      autoTimer = setTimeout(() => step(1), 950);
    }
  }

  function choose(card, option) {
    if (!card.grade || round.results.has(card)) return;
    if (card.multiple) {
      option.input.checked = !option.input.checked;
      const row = stage.querySelectorAll('.flow-opt')[card.options.indexOf(option)];
      row.setAttribute('aria-pressed', String(option.input.checked));
      row.classList.toggle('is-picked', option.input.checked);
      stage.querySelector('.flow-submit-choice').disabled = !card.options.some(({ input }) => input.checked);
      return;
    }
    option.input.checked = true;
    submitChoice(card);
  }

  function step(delta) {
    stopAuto();
    if (delta < 0 && round.cursor === 0) return;
    if (round.cursor + delta >= round.cards.length) round.done = true;
    else round.cursor += delta;
    render();
  }

  function renderPrompt(card) {
    const prompt = node('article', '', 'flow-card');
    prompt.dataset.studyCardActive = '';
    const top = node('div', '', 'flow-card-top');
    top.append(node('span', card.tag, 'flow-source-chip'));
    const outcome = round.results.get(card);
    const reviewOnly = !card.grade || card.element.dataset.check;
    if (reviewOnly) {
      const badge = node('span', '参考核对', 'desk-tag');
      badge.dataset.kind = 'recall';
      top.append(badge);
    }
    prompt.append(top);
    if (card.sharedCase) prompt.append(node('p', card.sharedCase, 'sub'));
    prompt.append(node('h2', card.stem, 'flow-stem'));

    if (card.grade && card.options.length) {
      const options = node('div', '', 'flow-options');
      for (const option of card.options) {
        const { input, label } = option;
        const row = button('', () => choose(card, option), 'flow-opt');
        row.append(node('span', input.value, 'flow-opt-key'), node('span', label));
        if (card.multiple) row.setAttribute('aria-pressed', String(input.checked));
        if (outcome) {
          row.disabled = true;
          const correct = card.multiple ? card.grade.dataset.grade.includes(input.value)
            : card.grade.dataset.grade === input.value;
          if (!reviewOnly && correct) row.classList.add('is-correct');
          else if (!reviewOnly && input.checked) row.classList.add('is-miss');
          else if (input.checked) row.classList.add('is-picked');
        } else if (card.multiple && input.checked) row.classList.add('is-picked');
        options.append(row);
      }
      prompt.append(options);
      if (card.multiple && !outcome) {
        const actions = node('div', '', 'flow-summary-actions');
        const submit = button('核对作答', () => submitChoice(card), 'primary flow-submit-choice');
        submit.disabled = !card.options.some(({ input }) => input.checked);
        actions.append(submit);
        prompt.append(actions);
      }
    } else if (!outcome) {
      const actions = node('div', '', 'flow-summary-actions');
      actions.append(button('翻开参考要点', () => {
        round.results.set(card, 'note');
        render();
      }, 'primary'));
      prompt.append(actions);
    }
    if (outcome) {
      const explain = node('div', '', 'flow-explain ' + (outcome === 'right' ? 'is-ok' : outcome === 'wrong' ? 'is-miss' : 'is-note'));
      explain.append(node('div', card.reply?.textContent || '参考要点', 'flow-explain-title'));
      for (const part of card.solution?.children || []) {
        if (part.tagName !== 'SUMMARY') explain.append(part.cloneNode(true));
      }
      prompt.append(explain);
    }

    byId('dock-prev').disabled = round.cursor === 0;
    const unsure = byId('dock-unsure');
    unsure.textContent = outcome === 'right' ? (marked(card) ? '✓ 已收错题' : '有点蒙 · 记错题')
      : (marked(card) ? '✓ 已标复习' : '标待复习');
    unsure.className = outcome === 'right' && marked(card) ? 'dock-btn is-soft-warn' : 'dock-btn';
    unsure.setAttribute('aria-pressed', String(marked(card)));
    unsure.onclick = () => toggleMark(card);
    const last = round.cursor + 1 === round.cards.length;
    byId('dock-next').textContent = outcome ? (last ? '看本轮小结 →' : '下一题 →') : (last ? '结束本轮' : '先跳过 ›');
    byId('dock-next').className = outcome ? 'dock-btn is-primary' : 'dock-btn';
    byId('dock-next').onclick = () => step(1);
    return prompt;
  }

  function renderSummary() {
    const summary = node('article', '', 'flow-summary');
    if (!round.cards.length) {
      summary.append(node('h2', '这个范围暂时没有题'), button('打开筛选', () => toggleDrawer(true)));
      return summary;
    }
    const gradable = round.cards.filter(card => card.grade && !card.element.dataset.check);
    const correct = gradable.filter(card => round.results.get(card) === 'right').length;
    const retry = round.cards.filter(card => round.results.get(card) === 'wrong' || round.unsure.has(card));
    if (gradable.length) {
      const ring = node('div', String(correct), 'flow-summary-ring');
      ring.append(node('small', ` / ${gradable.length}`));
      summary.append(ring);
    }
    const skipped = round.cards.filter(card => !round.results.has(card)).length;
    summary.append(node('h2', '本轮小结'), node('p', `完成 ${round.cards.length - skipped} 题 · 待回练 ${retry.length} 题 · 跳过 ${skipped} 题`));
    const actions = node('div', '', 'flow-summary-actions');
    if (retry.length) actions.append(button('趁热重练错题', () => start(retry), 'primary'));
    actions.append(button('再来下一轮 10 题 →', () => {
      const available = scope();
      const next = round.from + round.cards.length;
      size.value = '10';
      start(available, next < available.length ? next : 0);
    }, retry.length ? '' : 'primary'));
    actions.append(button('切整卷看全部解析', () => {
      round.paperSubmitted = true;
      setMode('paper');
      for (const card of round.cards) if (card.solution) card.solution.open = true;
      focusPractice();
    }));
    summary.append(actions);
    return summary;
  }

  function renderPaper() {
    const selected = new Set(round.cards);
    for (const card of cards) {
      card.element.hidden = !selected.has(card);
      if (card.grade) card.grade.hidden = true;
      if (!selected.has(card)) continue;
      if (card.solution) card.solution.hidden = !round.paperSubmitted;
      if (card.reply) card.reply.hidden = !round.paperSubmitted;
      for (const { input } of card.options) input.disabled = round.paperSubmitted;
    }
    for (const group of groups) {
      group.element.hidden = !group.element.querySelector('.question:not([hidden])');
      group.element.open = !group.element.hidden;
    }
    byId('flow-paper-submit').disabled = !round.cards.length || round.paperSubmitted;
  }

  function render() {
    stopAuto();
    const inFlow = mode === 'flow';
    const active = Boolean(round.cards.length) && !round.done;
    stage.hidden = !inFlow;
    paper.hidden = inFlow;
    dock.hidden = !inFlow || !active;
    byId('flow-counter').textContent = active ? `第 ${round.cursor + 1} / ${round.cards.length} 题`
      : (round.done ? '本轮完成' : '暂无匹配题目');
    byId('flow-progress-fill').style.width = (round.cards.length ? (round.done ? 1 : round.cursor / round.cards.length) * 100 : 0) + '%';
    if (inFlow) stage.replaceChildren(active ? renderPrompt(current()) : renderSummary());
    else renderPaper();
    updateFilter();
  }

  function setMode(value) {
    mode = value;
    for (const control of document.querySelectorAll('[data-flow-mode]')) {
      control.setAttribute('aria-pressed', String(control.dataset.flowMode === mode));
    }
    render();
  }

  function focusPractice() {
    const target = mode === 'flow' ? stage : paper;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  byId('dock-prev').onclick = () => step(-1);
  byId('filter-toggle').onclick = () => toggleDrawer();
  byId('flow-start').onclick = () => {
    toggleDrawer(false);
    start();
    focusPractice();
  };
  for (const control of [filter, groupFilter, size, ...scopeFilters]) control.addEventListener('change', () => {
    updateFilter();
    if (mode === 'paper') renderPaper();
  });
  for (const control of document.querySelectorAll('[data-flow-mode]')) {
    control.onclick = () => {
      setMode(control.dataset.flowMode);
      closeMenu();
      focusPractice();
    };
  }
  autoSwitch.onchange = () => {
    if (!autoSwitch.checked) stopAuto();
    try { localStorage.setItem(prefKey, autoSwitch.checked ? 'auto' : ''); } catch {}
  };
  for (const card of cards) {
    card.element.addEventListener('change', event => {
      if (mode === 'paper' && event.target.matches('.choices input')) {
        round.results.delete(card);
        if (card.reply) card.reply.textContent = '';
        byId('flow-paper-result').textContent = '';
      }
    });
  }
  paper.addEventListener('click', event => {
    if (event.target.closest('[data-mark]')) render();
  });
  byId('menu-wrong-btn').onclick = () => {
    filter.value = 'again';
    groupFilter.value = 'all';
    resetScopes();
    closeMenu();
    toggleDrawer(false);
    setMode('flow');
    start();
    focusPractice();
  };
  byId('flow-paper-submit').onclick = () => {
    round.paperSubmitted = true;
    for (const card of round.cards) {
      verifyChoice(card);
      if (card.solution) card.solution.open = true;
    }
    const results = [...round.results.values()];
    byId('flow-paper-result').textContent = `与来源一致 ${results.filter(result => result === 'right').length} 题 · 待回练 ${results.filter(result => result === 'wrong').length} 题`;
    render();
  };
  document.addEventListener('keydown', event => {
    if (mode !== 'flow' || round.done || !current() || event.defaultPrevented
      || event.altKey || event.ctrlKey || event.metaKey || event.target.closest('input,select,textarea,button,a,summary,[contenteditable]')) return;
    if (!byId('page-popover').hidden || !byId('filter-drawer').hidden) return;
    const card = current();
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      step(-1);
    } else if (round.results.has(card) && (event.key === ' ' || event.key === 'Enter' || event.key === 'ArrowRight')) {
      event.preventDefault();
      step(1);
    } else if (card.multiple && event.key === 'Enter' && card.options.some(({ input }) => input.checked)) {
      event.preventDefault();
      submitChoice(card);
    } else if (/^[1-5a-e]$/i.test(event.key)) {
      const option = /^[1-5]$/.test(event.key) ? card.options[Number(event.key) - 1]
        : card.options.find(({ input }) => input.value === event.key.toUpperCase());
      if (option && !round.results.has(card)) {
        event.preventDefault();
        choose(card, option);
      }
    }
  });

  function openLinkedRound() {
    const id = location.hash.slice(1);
    if (id === 'practice') {
      byId('flow-progress-wrap').scrollIntoView();
      return;
    }
    const linkedCard = cards.find(card => card.element.id === id);
    const linkedGroup = linkedCard?.group || groups.find(group => group.element.id && group.element.id === id);
    if (!linkedGroup) return;
    filter.value = 'all';
    groupFilter.value = linkedGroup.key;
    resetScopes();
    const list = scope();
    const offset = linkedCard ? list.indexOf(linkedCard) : 0;
    start(list, offset);
  }

  start();
  openLinkedRound();
  window.addEventListener('hashchange', openLinkedRound);
})();
