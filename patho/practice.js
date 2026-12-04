(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const el = (tag, text, className) => {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  };
  const redirectLegacy = () => {
    if (!location.hash.startsWith('#case-')) return false;
    location.replace('lab-review.html' + location.hash);
    return true;
  };
  if (redirectLegacy()) return;
  if (typeof pathoSlices === 'undefined' || !Array.isArray(pathoSlices)) {
    $('coverage').textContent = '切片资料加载失败。刷新后可重新载入。';
    $('export-catalog').disabled = true;
    return;
  }

  const sections = [
    ['development', '牙的发育', 3],
    ['tooth-tissue', '牙体组织', 13],
    ['pulp', '龋病、牙髓和根尖周病', 26],
    ['periodontal', '牙周组织病', 29],
    ['mucosa', '口腔黏膜病', 37],
    ['bone-dysplasia', '颌骨疾病', 38],
    ['salivary', '唾液腺疾病', 45],
    ['cysts', '口腔颌面部囊肿', 54],
    ['odontogenic', '牙源性肿瘤', 61],
    ['bone-tumor', '颌骨纤维骨性病变', 62],
    ['other', '其他肿瘤和瘤样病变', 70],
  ];
  const courseTitles = {
    '2.1': '第二章 牙的发育',
    '3.1': '第三章 牙体组织',
    '9.1': '牙髓病、根尖周炎',
    '10.1': '牙周组织病',
    '12.1': '第十三章 口腔黏膜病（二）',
    '13.1': '第十四章 颌骨疾病',
    '15.1': '第十七章 口腔颌面部囊肿',
    '16.1': '十八章 牙源性肿瘤',
    '17.1-2': '口腔颌面部其他组织来源的肿瘤和瘤样病变',
    '18.1': '实验四 龋病、牙髓病、根尖周病、牙周炎',
    '19.1': '实验五 口腔黏膜病',
    '20.1': '实验六 唾液腺疾病',
    '21.1': '实验七 牙源性肿瘤',
    '22.1': '实验八 颌骨疾病、囊肿与其他肿瘤',
    '23.1': '实验九 组织学、病理学切片观察',
  };
  const referenceLinks = {
    issva: ['ISSVA 血管异常分类', 'https://www.issva.org/classification'],
    north: ['North 等 · GLUT1 对照', 'https://pubmed.ncbi.nlm.nih.gov/10665907/'],
    mills: ['Mills 等 · 口鼻黏膜分叶状毛细血管瘤', 'https://pubmed.ncbi.nlm.nih.gov/7435775/'],
  };
  const entries = pathoSlices.filter(row => (
    row && typeof row.name === 'string' && row.name && /^\d{2}$/.test(row.id)
  ));
  const cards = new Map(entries.map(row => [row.id, row]));
  const normalizeName = name => String(name || '').normalize('NFKC').replace(/\s+/g, '').toLowerCase();
  const groups = sections.map(([id, title, last], index) => ({
    id, title, entries: entries.filter(row => Number(row.id) > (sections[index - 1]?.[2] || 0) && Number(row.id) <= last),
  }));
  const lesson = (code, pages) => courseTitles[code] && pages
    ? `学习通 ${code.replace('-2', '（第二份）')}《${courseTitles[code]}》第 ${pages} 页` : '';
  const book = pages => pages ? `李铁军第 3 版教材 PDF 第 ${pages} 页` : '';
  const standard = row => `《切片名字统一标准(新).docx》第 ${Number(row.id)} 项`;
  const textSources = row => {
    const lessons = Array.isArray(row.lessons) ? row.lessons.filter(Array.isArray) : [];
    return [book(row.book), ...lessons.map(([code, pages]) => lesson(code, pages))].filter(Boolean);
  };
  const photoSource = row => {
    const photo = row.photo;
    if (!photo) return '';
    if (photo.book && photo.figure) return `${book(photo.book)} · 图 ${photo.figure}`;
    return lesson(photo.lesson, photo.page);
  };
  const hasText = row => Boolean(row.clue && textSources(row).length);
  const hasImage = row => hasText(row) && Boolean(photoSource(row));
  const refs = row => (Array.isArray(row.check) ? row.check : []).map(key => referenceLinks[key]).filter(Boolean);
  const label = row => hasImage(row) ? '有照片' : '仅文字';
  const photoUrl = row => `photos/${row.id}.webp`;
  const keyFor = (type, row) => `${type}-${row.id}`;
  const questionFor = key => {
    const [, type, id] = /^(text|image)-(\d{2})$/.exec(key) || [];
    const row = cards.get(id);
    if (!row || !(type === 'image' ? hasImage(row) : hasText(row))) return null;
    return { type, row };
  };

  const photoCount = entries.filter(hasImage).length;
  $('coverage').textContent = `${entries.length} 项标准切片 · ${photoCount} 项有原始照片 · ${entries.length - photoCount} 项仅文字特征`;

  for (const group of groups) {
    $('topic').add(new Option(group.title, group.id));
  }

  function filterAnswers() {
    const answer = $('answer');
    const query = normalizeName($('answer-filter').value);
    const selected = answer.value;
    const options = [];
    for (const group of groups) {
      const matches = group.entries.filter(row => normalizeName(row.name).includes(query) || row.id.includes(query));
      if (!matches.length) continue;
      const optionGroup = el('optgroup');
      optionGroup.label = group.title;
      for (const row of matches) optionGroup.append(new Option(row.name, row.id));
      options.push(optionGroup);
    }
    answer.replaceChildren(new Option(options.length ? '请选择' : '没有匹配的切片', ''), ...options);
    if ([...answer.options].some(option => option.value === selected)) answer.value = selected;
  }

  function renderCatalog() {
    const query = $('search').value.trim().normalize('NFKC').toLowerCase();
    const media = $('media-filter').value;
    const target = $('catalog-body');
    target.replaceChildren();
    let shown = 0;
    for (const group of groups) {
      const matches = group.entries.filter(row => (
        (!query || row.id.includes(query) || row.name.normalize('NFKC').toLowerCase().includes(query))
        && (media === 'all' || (media === 'image' ? hasImage(row) : !hasImage(row)))
      ));
      if (!matches.length) continue;
      const section = el('tr', '', 'slice-group');
      const title = el('th', group.title);
      title.colSpan = 4;
      section.append(title);
      target.append(section);
      for (const row of matches) {
        const tr = el('tr');
        const cell = el('td');
        const link = el('a', row.name);
        link.href = `#slice-${row.id}`;
        cell.append(link);
        tr.append(el('td', row.id), cell, el('td', label(row)), el('td', row.book ? `P${row.book}` : '—'));
        target.append(tr);
      }
      shown += matches.length;
    }
    $('catalog-count').textContent = shown ? `显示 ${shown} / ${entries.length} 项` : '没有匹配的切片';
  }

  function sourcesBlock(row, type) {
    const extra = refs(row);
    const list = el('ul', '', 'src');
    if (type === 'image' && photoSource(row)) list.append(el('li', `照片 · ${photoSource(row)}`));
    for (const source of textSources(row)) list.append(el('li', source));
    list.append(el('li', `标准答案 · ${standard(row)}`));
    for (const [title, href] of extra) {
      const item = el('li');
      const link = el('a', title);
      link.href = href;
      item.append('术语核对 · ', link);
      list.append(item);
    }
    return list;
  }

  function photoFigure(row, inQuiz) {
    const figure = el('figure', '', 'slice-photo');
    const lightbox = el('div', '', 'panel lightbox');
    const img = el('img');
    img.alt = inQuiz ? '本题的原始显微视野' : `${row.name}的原始显微视野`;
    lightbox.append(img);
    figure.append(lightbox);
    if (!inQuiz) {
      const caption = el('figcaption', photoSource(row));
      const full = el('a', '打开大图');
      full.href = photoUrl(row);
      caption.append(' · ', full);
      figure.append(caption);
      img.addEventListener('error', () => {
        figure.replaceChildren(el('p', '照片暂时无法加载，可继续查看文字特征。', 'src'));
      }, { once: true });
      img.src = photoUrl(row);
    }
    return { figure, img };
  }

  function renderCards() {
    const target = $('card-list');
    for (const group of groups) {
      if (!group.entries.length) continue;
      const section = el('section', '', 'slice-card-list');
      section.append(el('h3', group.title));
      for (const row of group.entries) {
        const card = el('details', '', 'slice-card');
        card.id = `slice-${row.id}`;
        const summary = el('summary');
        summary.append(el('strong', row.name), el('span', ` · ${label(row)}`, 'src'));
        const points = el('dl');
        for (const [term, content] of [
          ['关键特征', row.clue], ['相似切片鉴别', row.contrast], ['常考点', row.focus],
        ]) {
          points.append(el('dt', term), el('dd', content || '资料待核'));
        }
        card.append(summary, points, el('h4', '出处'), sourcesBlock(row, 'text'));
        if (hasImage(row)) {
          card.addEventListener('toggle', () => {
            if (card.open && !card.querySelector('figure')) points.after(photoFigure(row, false).figure);
          });
        }
        section.append(card);
      }
      target.append(section);
    }
  }

  function openLinkedCard() {
    if (redirectLegacy()) return;
    const id = /^#slice-(\d{2})$/.exec(location.hash)?.[1];
    const card = id && $(`slice-${id}`);
    if (card) {
      card.open = true;
      card.scrollIntoView({ block: 'start' });
    }
  }

  function exportCatalog() {
    const columns = ['序号', '标准切片名', '材料', '描述题出处', '照片题出处', '标准名出处', '术语补核'];
    const rows = entries.map(row => [
      row.id, row.name, label(row), textSources(row).join(' / '), photoSource(row), standard(row),
      refs(row).map(([title, url]) => title + ' ' + url).join(' / '),
    ]);
    const csv = [columns, ...rows].map(row => row.map(cell => '"' + cell.replaceAll('"', '""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
    const link = el('a');
    link.href = url;
    link.download = '口腔组织病理学-切片出处表.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const storageKey = 'med-imaging-exam:patho-slices:v1';
  const validKeys = values => Array.isArray(values) ? [...new Set(values.filter(key => questionFor(key)))] : [];
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  function loadProgress() {
    try {
      const stored = JSON.parse(localStorage.getItem(storageKey));
      const oldSession = stored?.session;
      const queue = validKeys(oldSession?.queue);
      const result = queue.length && ['right', 'wrong', 'shown'].includes(oldSession?.result) ? oldSession.result : '';
      const typed = typeof oldSession?.typed === 'string' ? oldSession.typed.slice(0, 120)
        : cards.get(oldSession?.picked)?.name || '';
      const session = oldSession && Array.isArray(oldSession.queue)
        ? { queue, result, typed, done: count(oldSession.done), skips: count(oldSession.skips), fallbacks: count(oldSession.fallbacks) }
        : null;
      return { pending: new Set(validKeys(stored?.pending)), session };
    } catch {
      return { pending: new Set(), session: null };
    }
  }
  const progress = loadProgress();
  const answerInput = $('answer-input');
  const picker = document.querySelector('.slice-picker-fold');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let inputReady = false;
  let composing = false;
  let questionMotion;

  function save() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ pending: [...progress.pending], session: progress.session }));
    } catch {
      // This round still works when the browser does not allow persistent storage.
    }
    $('retry').textContent = progress.pending.size ? `回练待答（${progress.pending.size}）` : '回练待答';
    $('retry').disabled = !progress.pending.size;
  }

  function pool() {
    const topic = $('topic').value;
    const mode = $('mode').value;
    const scope = topic === 'all' ? entries : (groups.find(group => group.id === topic)?.entries || []);
    return scope.filter(mode === 'image' ? hasImage : hasText).map(row => (
      keyFor(mode === 'mixed' ? (hasImage(row) ? 'image' : 'text') : mode, row)
    ));
  }

  function showPool() {
    const size = pool().length;
    $('pool-count').textContent = size ? `可出 ${size} 题` : '这一范围暂无该类型的题';
    $('start').disabled = !size;
  }

  function start(keys, limit, focus = true) {
    const queue = [...keys];
    for (let i = queue.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    progress.session = { queue: queue.slice(0, limit), done: 0, skips: 0, fallbacks: 0, result: '', typed: '' };
    save();
    renderQuestion(focus);
  }

  function syncAnswerControls() {
    const locked = !inputReady || Boolean(progress.session?.result);
    answerInput.disabled = locked;
    $('answer').disabled = locked;
    $('submit').disabled = locked || !normalizeName(answerInput.value);
    $('reveal').disabled = locked;
  }

  function showComparison(feedback, typed, official) {
    const comparison = el('dl', '', 'answer-compare');
    for (const [label, value] of [['你写的', typed], ['标准名', official]]) {
      const item = el('div');
      item.append(el('dt', label), el('dd', value));
      comparison.append(item);
    }
    feedback.append(comparison);
  }

  function renderQuestion(focus = false) {
    const session = progress.session;
    const current = session?.queue[0];
    const question = questionFor(current);
    const target = $('question');
    target.hidden = !question;
    if (!question) {
      if (session) {
        const missedData = session.skips ? ` · ${session.skips} 项缺资料未判分` : '';
        $('practice-status').textContent = `本轮结束 · 答对 ${session.done} 题${missedData}`;
      }
      return;
    }
    if (target.dataset.prompt !== current) {
      target.dataset.prompt = current;
      questionMotion?.cancel();
      if (!reducedMotion.matches && target.animate) {
        questionMotion = target.animate([
          { opacity: 0.65, transform: 'translateY(6px)' },
          { opacity: 1, transform: 'none' }
        ], { duration: 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
      }
    }
    const { row, type } = question;
    const isImage = type === 'image';
    const result = session.result;
    const unavailable = session.fallbacks ? ` · ${session.fallbacks} 张照片未载入，已改为描述题` : '';
    $('practice-status').textContent = `已答对 ${session.done} 题 · 队列还有 ${session.queue.length} 题${unavailable}`;
    $('question-heading').textContent = isImage ? '看照片认标准切片名' : '按特征认标准切片名';
    $('question-clue').textContent = isImage ? (row.photo.cue || '观察照片中的组织结构，输入对应的标准切片名。') : row.clue;
    const photo = $('question-photo');
    photo.replaceChildren();
    photo.hidden = !isImage;
    answerInput.value = session.typed;
    $('answer').value = '';
    if ($('answer-filter').value) {
      $('answer-filter').value = '';
      filterAnswers();
    }
    if (window.StudyDeskShell) window.StudyDeskShell.setDetailsOpen(picker, false, { animate: false });
    else picker.open = false;
    $('answer-form').hidden = Boolean(result);
    $('next-controls').hidden = !result;
    $('next').textContent = session.queue.length === 1 && result === 'right' ? '完成本轮' : '下一题';
    const feedback = $('feedback');
    feedback.replaceChildren();
    feedback.hidden = !result;
    feedback.dataset.result = result;
    if (result) {
      const verdict = result === 'right' ? '答对' : (result === 'wrong' ? '答错，稍后重出' : '已核对，稍后重出');
      feedback.append(el('strong', result === 'wrong' ? verdict : `${verdict} · ${row.name}`));
      if (result === 'wrong') showComparison(feedback, session.typed, row.name);
      if (result === 'right' && session.typed !== row.name) feedback.append(el('p', `标准写法：${row.name}`, 'src'));
      feedback.append(el('p', row.clue), el('p', row.contrast), el('p', row.focus), sourcesBlock(row, type));
    }
    inputReady = !isImage;
    syncAnswerControls();
    if (isImage) {
      const { figure, img } = photoFigure(row, true);
      photo.append(figure);
      img.addEventListener('load', () => {
        if (!img.isConnected) return;
        inputReady = true;
        syncAnswerControls();
        if (focus && !result && document.activeElement === $('question-heading')) answerInput.focus({ preventScroll: true });
      }, { once: true });
      img.addEventListener('error', () => {
        if (!img.isConnected || session.queue[0] !== current) return;
        if (result) {
          photo.replaceChildren(el('p', '照片暂时无法加载。', 'src'));
          return;
        }
        progress.pending.delete(current);
        const fallback = keyFor('text', row);
        if (questionFor(fallback)) {
          session.queue = [fallback, ...session.queue.slice(1).filter(key => key !== fallback)];
          session.fallbacks++;
          session.typed = '';
        } else {
          session.queue.shift();
          session.skips++;
        }
        save();
        renderQuestion(focus);
      }, { once: true });
      img.src = photoUrl(row);
    }
    if (focus) (inputReady && !result ? answerInput : $('question-heading')).focus();
  }

  function checkAnswer(reveal) {
    const session = progress.session;
    const key = session?.queue[0];
    const question = questionFor(key);
    const typed = answerInput.value;
    const official = normalizeName(question?.row.name);
    if (!question || !inputReady || session.result || !official || (!reveal && !normalizeName(typed))) return;
    session.typed = typed;
    session.result = reveal ? 'shown' : (normalizeName(typed) === official ? 'right' : 'wrong');
    if (session.result === 'right') progress.pending.delete(key);
    else progress.pending.add(key);
    save();
    renderQuestion();
    $('next').focus();
  }

  function startSelected(focus = true) {
    const keys = pool();
    if (!keys.length) return;
    const size = $('quantity').value;
    start(keys, size === 'all' ? keys.length : Number(size), focus);
  }

  $('setup').addEventListener('submit', event => {
    event.preventDefault();
    startSelected();
  });
  $('retry').addEventListener('click', () => {
    if (progress.pending.size) start(progress.pending, progress.pending.size);
  });
  function saveDraft() {
    if (!progress.session || progress.session.result) return;
    progress.session.typed = answerInput.value;
    syncAnswerControls();
    save();
  }

  answerInput.addEventListener('input', saveDraft);
  answerInput.addEventListener('compositionstart', () => { composing = true; });
  answerInput.addEventListener('compositionend', () => { composing = false; });
  $('answer-filter').addEventListener('input', filterAnswers);
  $('answer-filter').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
  });
  $('answer').addEventListener('change', () => {
    const row = cards.get($('answer').value);
    if (!row || answerInput.disabled) return;
    answerInput.value = row.name;
    saveDraft();
    if (window.StudyDeskShell) window.StudyDeskShell.setDetailsOpen(picker, false);
    else picker.open = false;
    answerInput.focus();
  });
  $('answer-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!composing) checkAnswer(false);
  });
  $('reveal').addEventListener('click', () => checkAnswer(true));
  $('next').addEventListener('click', () => {
    const session = progress.session;
    if (!session?.result) return;
    const key = session.queue.shift();
    if (session.result === 'right') session.done++;
    else session.queue.push(key);
    session.typed = '';
    session.result = '';
    save();
    renderQuestion(true);
    if (!session.queue.length) $('start').focus();
  });
  $('mode').addEventListener('change', showPool);
  $('topic').addEventListener('change', showPool);
  $('search').addEventListener('input', renderCatalog);
  $('media-filter').addEventListener('change', renderCatalog);
  $('export-catalog').addEventListener('click', exportCatalog);
  window.addEventListener('hashchange', openLinkedCard);
  const requestedMedia = new URLSearchParams(location.search).get('media');
  if (requestedMedia === 'image' || requestedMedia === 'text') $('media-filter').value = requestedMedia;
  renderCatalog();
  renderCards();
  filterAnswers();
  showPool();
  if (progress.session) {
    save();
    renderQuestion();
  } else {
    startSelected(false);
  }
  openLinkedCard();
})();
