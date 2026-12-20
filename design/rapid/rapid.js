(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  function button(label, fn, cls) {
    const b = el('button', label, cls);
    b.type = 'button';
    b.addEventListener('click', fn);
    return b;
  }
  function show(node, text) {
    node.hidden = !text;
    node.textContent = text || '';
  }
  const evidence = {
    key: '学习通标准答案', mark: '学习通满分或正确批阅', match: '同题批阅核对',
    doc: '学习通资料附答', slide: '课件原标', dispute: '原标有疑点',
    ref: '参考答案', guide: '参考要点', hold: '暂无唯一答案'
  };
  const labels = {right: '独立答对', assisted: '提示后答对', look: '看过答案', wrong: '待回练', read: '看过依据'};
  const canGrade = q => Boolean(q.o && q.a && ['key','mark','match','doc','slide'].includes(q.proof));
  const keyOf = q => q.same || q.id;
  const isReference = q => ['dispute','ref','guide','hold'].includes(q.proof);
  const sourceLabel = q => q.a ? q.basis || evidence[q.proof] : evidence.hold;
  const solutionFor = q => !q.a ? '' : !q.o ? q.a :
    [...q.a].map(c => c+'  '+q.o[c.charCodeAt(0)-65]).join('\n');
  const annotation = q => [q.note,q.origin].filter(Boolean).join(' ');
  const peerLabel = q => q.near ? '对照题库近题 →' : '对照题库原题 →';
  function peerHref(q) {
    if (data.course === 'psych' && /^(?:zt|ch)[\w-]+$/.test(q.peer || '')) return './practice.html#' + q.peer;
    return '';
  }
  const origin = q => q.paper.title + ' · ' + (/章|^P/.test(q.n) ? q.n : '第 ' + q.n + ' 题');
  const short = q => q.paper.short + ' · ' + q.n;
  const bank = new Map(), cousins = new Map(), tracks = new Map(), steps = new Map();
  const variants = new Map();
  const types = {single:'单选', multi:'多选', fill:'填空', judge:'判断'};
  const typeLinks = document.querySelectorAll('.desk-segment [data-track]');
  let data, initial;
  function indexData() {
    data = JSON.parse($('rapid-data').textContent);
    if (!data || data.course !== document.body.dataset.course || !data.rounds.length) throw Error();
    for (const p of data.papers) {
      const list = [];
      for (const row of p.items) {
        const id = p.id + ':' + row.n;
        if (!p.id || !row.n || !row.q || !Object.hasOwn(evidence, row.proof) || bank.has(id)) throw Error();
        const q = {...row, id, paper:p};
        if (!q.a && q.proof !== 'dispute') q.proof = 'hold';
        if (q.o && (!Array.isArray(q.o) || q.o.length < 2 || q.o.length > 5 ||
          q.o.some(v => !v) || (q.a && (!/^[A-E]+$/.test(q.a) ||
          [...q.a].some(c => !q.o[c.charCodeAt(0)-65]) ||
          [...new Set(q.a)].sort().join('') !== q.a || (q.type === '多选') !== (q.a.length > 1))))) throw Error();
        bank.set(id, q);
        if (!cousins.has(keyOf(q))) cousins.set(keyOf(q), []);
        cousins.get(keyOf(q)).push(q);
        list.push(id);
      }
      tracks.set('paper/' + p.id, list);
    }
    for (const id of cousins.keys()) if (!bank.has(id)) throw Error();
    const order = [];
    for (const r of data.rounds) {
      r.items.forEach((id, index) => {
        if (!bank.has(id) || steps.has(id)) throw Error();
        steps.set(id, {round:r, index});
        order.push(id);
      });
    }
    if (new Set(order.map(id => keyOf(bank.get(id)))).size !== cousins.size || order.length !== cousins.size) throw Error();
    tracks.set('plan', order);
    if (data.course === 'xigai') {
      for (const [name,type] of Object.entries(types)) {
        const ids = order.filter(id => bank.get(id).type === type && !bank.get(id).paper.extra);
        if (ids.length) tracks.set(name,ids);
      }
    }
    // A changed option can reverse a key. Keep each variant's own answer and record.
    for (const pair of data.contrasts || []) {
      if (pair.length !== 2 || pair[0] === pair[1] || pair.some(id => !cousins.has(id) || variants.has(id))) throw Error();
      const [first,second] = pair;
      variants.set(first,second);
      variants.set(second,first);
    }
    if (variants.size) tracks.set('contrast',[...variants.keys()]);
    const slides = [...bank.keys()].filter(id => id.startsWith('ppt'));
    if (slides.length) tracks.set('slides',slides);
    if (data.course === 'psych') {
      // The transcript guides topic order only. All prompts come from the exam and teacher files.
      const example = data.rounds.filter(r => r.example).flatMap(r => r.items);
      const focus = data.rounds.filter(r => r.focus && !r.example).flatMap(r => r.items);
      if (example.length) tracks.set('example',example);
      tracks.set('class',[...example,...focus]);
    }
    initial = order[0];
  }
  try { indexData(); }
  catch {
    $('error').hidden = false;
    ['pick','auto','read','wrong','marked','answers-open'].forEach(id => $(id).disabled = true);
    return;
  }

  const storeKey = 'study-desk:rapid:' + data.course + ':1';
  const originalCount = data.rounds.filter(r => !r.extra).reduce((n,r) => n+r.items.length,0);
  const occurrences = data.papers.filter(p => !p.extra).reduce((n,p) => n+p.items.length,0);
  $('plan-note').textContent = data.note;
  $('inventory').textContent = data.date + ' 核对。' + data.summary + ' 速刷按题干和选项合并重复题。选卷可回到原题顺序。';
  $('coverage').textContent = occurrences + ' 题次 · 去重 ' + originalCount + ' 题';
  for (const [label,href] of data.links) {
    const link = el('a',label);
    link.href = href;
    $('links').append(link);
  }

  // Persist IDs and outcome types only. Drafts and selected letters live in this tab.
  let track = 'plan', list = [], pos = 0, current = null, timer = 0;
  const cursors = new Map(), records = new Map(), wrong = new Map(), marked = new Map(), drafts = new Map();
  function recordIds(map, ids) {
    if (!Array.isArray(ids)) return;
    for (const id of ids) {
      const q = bank.get(id);
      if (q && (map !== wrong || canGrade(q))) map.set(keyOf(q), id);
    }
  }
  function load() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(storeKey) || '{}'); }
    catch { $('storage').hidden = false; }
    if (!saved || typeof saved !== 'object') return;
    for (const [id, state] of Object.entries(saved.records || {})) {
      const q = bank.get(id);
      if (!q || !Object.hasOwn(labels,state)) continue;
      // Never carry a prior grade onto a question now flagged for self-check.
      if (['right','assisted','wrong'].includes(state) && !canGrade(q)) continue;
      const key = keyOf(q);
      if (id === key || !records.has(key)) records.set(key,state);
    }
    recordIds(wrong, saved.wrong);
    recordIds(marked, saved.marked);
    if (typeof saved.track === 'string') track = saved.track;
    for (const [name,id] of Object.entries(saved.cursors || {})) {
      const q = bank.get(id);
      if (q) cursors.set(name,name === 'plan' && !steps.has(id) ? keyOf(q) : id);
    }
    $('auto').checked = saved.auto === true;
  }
  function save() {
    if (current) cursors.set(track,current.id);
    try {
      localStorage.setItem(storeKey,JSON.stringify({
        track, cursors:Object.fromEntries(cursors), records:Object.fromEntries(records),
        wrong:[...wrong.values()], marked:[...marked.values()], auto:$('auto').checked
      }));
    } catch { $('storage').hidden = false; }
  }
  function refreshCounters() {
    $('wrong').textContent = '错题回练 ' + wrong.size;
    $('wrong').disabled = !wrong.size;
    $('marked').textContent = '已标记 ' + marked.size;
    $('marked').disabled = !marked.size;
    $('back').hidden = track === 'plan';
    $('focus-set').hidden = !(track === 'plan' || track === 'fill') || !current;
    $('record').textContent = current ? labels[records.get(keyOf(current))] || '' : '';
    if (!current) return;
    const active = marked.has(keyOf(current));
    $('star').setAttribute('aria-pressed',String(active));
    $('star').querySelector('span').textContent = active ? '已标记' : '标记';
  }
  function cancel() { clearTimeout(timer); }
  function queue(name) {
    if (name === 'wrong') return [...wrong.values()];
    if (name === 'marked') return [...marked.values()];
    if (name === 'unseen') return tracks.get('plan').filter(id => !records.has(keyOf(bank.get(id))));
    return tracks.get(name) || [];
  }
  function openTrack(name, id, focus = true) {
    const items = queue(name);
    track = items.length ? name : 'plan';
    list = items.length ? items : tracks.get(track);
    for (const link of typeLinks) {
      if (link.dataset.track === track) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if (track === 'wrong') {
      for (const value of list) drafts.delete(value);
    }
    const start = list.indexOf(id || cursors.get(track));
    if ($('picker').open) $('picker').close();
    move(Math.max(0,start), focus);
  }
  function titleHere() {
    if (track === 'plan') return steps.get(current.id).round.title;
    if (Object.hasOwn(types,track)) return '全部' + types[track];
    return ({wrong:'错题回练', marked:'已标记', unseen:'尚未核对', class:'课堂题型',
      example:'课堂原例', contrast:'同题干换选项', slides:'课件原题'})[track] || current.paper.short;
  }
  function getDraft() {
    if (!drafts.has(current.id)) drafts.set(current.id, {
      choices:'', text:'', helped:false, status:'', diff:''
    });
    return drafts.get(current.id);
  }
  function focusQuestion(focus) {
    if (!focus) return;
    (current ? $('stem') : $('finish-title')).focus({preventScroll:true});
    window.scrollTo({top:0,behavior:'instant'});
  }
  function move(index, focus = true) {
    cancel();
    if (index < 0 || index > list.length) return;
    if (index === list.length) return finish();
    pos = index;
    current = bank.get(list[pos]);
    const q = current;
    const group = track === 'plan' ? steps.get(q.id) : null;
    $('round').textContent = titleHere();
    $('position').textContent = (group ? group.index + 1 : pos + 1) + ' / ' + (group ? group.round.items.length : list.length);
    $('finish').hidden = true;
    $('question').hidden = false;
    $('source').hidden = false;
    $('source').open = false;
    $('kind').textContent = q.type;
    $('number').textContent = q.n.includes('章') ? q.n : (q.paper.id === 'exam' ? '期中' : q.paper.short) +
      (/^P/.test(q.n) ? ' · ' + q.n : ' · 第 ' + q.n + ' 题');
    const extra = cousins.get(keyOf(q));
    const variant = bank.get(variants.get(keyOf(q)));
    show($('proof'), !q.a ? '待核 · 不判分' : q.proof === 'dispute' ? '分歧 · 自核' :
      !canGrade(q) ? '自核' : variant ? '选项有变' : extra.length>1 ? extra.length + ' 处出现' : '');
    $('passage').hidden = !q.context;
    $('case-title').textContent = q.context ? q.group : '';
    $('context').textContent = q.context || '';
    $('stem').textContent = q.q;
    $('choices').replaceChildren();
    for (const [j, value] of (q.o || []).entries()) {
      const letter = String.fromCharCode(j+65);
      const b = button('', () => select(letter),'flow-opt');
      b.dataset.letter = letter;
      b.append(el('span',letter,'flow-opt-key'),el('span',value));
      $('choices').append(b);
    }
    $('draft-row').hidden = Boolean(q.o);
    $('draft').value = getDraft().text;
    $('prev').disabled = pos === 0;
    $('next').textContent = pos+1 === list.length ? '看小结' :
      group && group.index+1 === group.round.items.length ? '下一组' : '下一题';
    $('origin').textContent = sourceLabel(q);
    $('evidence').textContent = '学习通 · ' + origin(q) + '。' + ({
      key:'取原卷公布的标准答案。', mark:'取平台批为正确或给满分的选项或填空。',
      match:'同题逐项对照，选项按本卷顺序显示。', doc:'按资料随题附答核对。',
      slide:'取本页练习的原标答案。', dispute:'原标、正文或题意有差异。点“看答案”对照不同口径，不计对错。',
      ref:'按所列资料自核，未见本题平台标准答案。', guide:'原件未附答案，按引用资料自核。',
      hold:'现有依据不足，暂不计对错。'
    })[q.proof];
    $('twins').replaceChildren();
    for (const twin of extra) if (twin.id !== q.id) {
      $('twins').append(button('同题 · ' + short(twin), () => openTrack('paper/'+twin.paper.id,twin.id)));
    }
    if (variant) {
      $('evidence').append(' 另有一道同题干的题，选项有变。两题分别核对和记录。');
      $('twins').append(button('换一版 · ' + short(variant), () => openTrack('contrast',keyOf(variant))));
    }
    if ($('read').checked && !getDraft().status) reveal(false);
    else update();
    focusQuestion(focus);
  }
  function update(announce = false) {
    const q = current, d = getDraft();
    const right = d.status === 'ok', miss = d.status === 'miss', shown = right || d.status === 'shown';
    for (const b of $('choices').children) {
      const c = b.dataset.letter, chosen = d.choices.includes(c);
      b.setAttribute('aria-disabled', String(shown));
      b.setAttribute('aria-pressed',String(chosen));
      b.classList.toggle('is-picked',!shown && chosen);
      b.classList.toggle('is-correct',shown && canGrade(q) && Boolean(q.a?.includes(c)));
      b.classList.toggle('is-miss',miss && c === d.diff && chosen);
    }
    $('reveal').textContent = shown ? '再试' : q.a ? '看答案' : '看依据';
    $('check').hidden = shown || q.type !== '多选' || !canGrade(q);
    $('check').disabled = !d.choices;
    $('feedback').hidden = !d.status;
    $('feedback').className = 'flow-explain ' + (right ? 'is-ok' : miss ? 'is-miss' : 'is-note');
    let verdict = '';
    if (right) verdict = d.helped ? '这次选对了' : '答对了';
    else if (miss) {
      const picked = d.choices.includes(d.diff);
      verdict = q.type === '多选' ? (picked ? d.diff + ' 多选了，再试一次。' : '少选了 ' + d.diff + '，补上再核对。')
        : d.diff + ' 不符合题意，换一个试试。';
    } else if (shown) verdict = !q.a ? '暂不判分' :
      sourceLabel(q) + (isReference(q) ? ' · 自核' : '');
    $('verdict').textContent = verdict;
    show($('answer'), shown ? solutionFor(q) : '');
    show($('alternative'), shown ? q.alternate : '');
    show($('explanation'), shown ? annotation(q) : '');
    const peer = $('peer');
    peer.hidden = !(shown && peerHref(q));
    peer.removeAttribute('href');
    if (!peer.hidden) {
      peer.href = peerHref(q);
      peer.textContent = peerLabel(q);
    }
    const link = $('reference');
    link.hidden = !(shown && q.link);
    link.removeAttribute('href');
    if (!link.hidden) {
      link.textContent = q.link[0] + ' ↗';
      link.href = q.link[1];
    }
    refreshCounters();
    save();
    if (announce && d.status) {
      const dock = document.querySelector('.flow-dock');
      const box = dock.getBoundingClientRect();
      if (box.bottom > innerHeight - 8) {
        const long = box.bottom - $('feedback').getBoundingClientRect().top > innerHeight - 154;
        if (long) $('feedback').scrollIntoView({block:'start',behavior:'instant'});
        else dock.scrollIntoView({block:'end',behavior:'instant'});
      }
    }
  }
  function select(letter) {
    if (!current?.o || !current.o[letter.charCodeAt(0)-65]) return;
    const d = getDraft();
    if (d.status === 'ok' || d.status === 'shown') return;
    d.status = '';
    if (current.type === '多选') {
      d.choices = d.choices.includes(letter) ? d.choices.replace(letter,'') : [...d.choices,letter].sort().join('');
      update();
    } else {
      d.choices = letter;
      if (canGrade(current)) compare();
      else reveal();
    }
  }
  function compare() {
    if (!current || !canGrade(current)) return;
    const d = getDraft(), q = current;
    if (!d.choices || d.status) return;
    d.diff = [...d.choices].find(c => !q.a.includes(c)) || [...q.a].find(c => !d.choices.includes(c));
    if (d.diff) {
      d.status = 'miss';
      d.helped = true;
      wrong.set(keyOf(q),q.id);
      records.set(keyOf(q),'wrong');
    } else {
      d.status = 'ok';
      if (!d.helped) wrong.delete(keyOf(q));
      records.set(keyOf(q), d.helped ? 'assisted' : 'right');
    }
    update(true);
    if (!d.diff && $('auto').checked && !$('read').checked && pos+1 < list.length) {
      timer = setTimeout(() => {
        if (!document.hidden && !$('picker').open && $('preferences').hidden && current === q) move(pos+1);
      }, 880);
    }
  }
  function reveal(announce = true) {
    cancel();
    if (!current) return;
    const d = getDraft(), key = keyOf(current);
    d.status = 'shown';
    d.helped = true;
    if (!records.has(key)) records.set(key,current.a ? 'look' : 'read');
    update(announce);
  }
  function revealOrReset() {
    if (!current) return;
    cancel();
    const d = getDraft();
    if (d.status === 'ok' || d.status === 'shown') {
      $('read').checked = false;
      d.status = d.diff = d.choices = '';
      d.helped = true;
      update();
      if (current.o) $('choices').firstElementChild.focus();
      else $('draft').focus();
    } else reveal();
  }
  function finish() {
    cancel();
    const ids = [...new Set(list.map(id => keyOf(bank.get(id))))];
    const count = name => ids.filter(k => records.get(k) === name).length;
    const pending = ids.filter(k => !records.has(k)).length;
    current = null;
    $('question').hidden = $('source').hidden = true;
    $('finish').hidden = false;
    $('round').textContent = '本次范围';
    $('position').textContent = ids.length + ' 道不同题';
    $('finish-title').textContent = track === 'plan' ? '已到最后一题，现有材料到这里。' : '这组已到末题。';
    $('finish-detail').textContent = '最近记录中，独立答对 ' + count('right') + ' 题，提示后答对 ' + count('assisted') +
      ' 题，答错 ' + count('wrong') + ' 题，查看答案或依据 ' + (count('look')+count('read')) +
      ' 题，尚未核对 ' + pending + ' 题。';
    const area = $('finish-actions');
    area.replaceChildren();
    if (wrong.size) area.append(button('回练错题 ' + wrong.size,() => openTrack('wrong', [...wrong.values()][0])));
    const rest = queue('unseen');
    if (rest.length) area.append(button('接着做未核对题',() => openTrack('unseen',rest[0])));
    if (track !== 'plan') area.append(button('回到速刷',() => openTrack('plan')));
    area.append(button('从头再练本组',() => {
      const first = list[0];
      for (const id of list) drafts.delete(id);
      openTrack(track,first);
    }));
    area.append(button('返回末题',() => move(list.length-1)));
    refreshCounters();
    focusQuestion(true);
  }

  const picker = $('picker');
  const tabs = {plan:'速刷顺序', papers:'按原卷', sheet:'答题卡', find:'搜原题'};
  const flatten = text => text.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'').toLowerCase();
  let searchText = '';
  const searchable = new Map();
  function findQuestion(menu) {
    const field = el('input');
    field.type = 'search';
    field.id = 'find-question';
    field.autocomplete = 'off';
    field.setAttribute('aria-label','搜索题干、选项或出处');
    field.placeholder = '输入题干、选项或出处的关键词';
    const status = el('p');
    status.setAttribute('role','status');
    const results = el('div');
    menu.append(field,status,results);
    if (!searchable.size) for (const [id,q] of bank) {
      searchable.set(id,flatten([q.q,...(q.o || []),q.context || '',origin(q)].join(' ')));
    }
    function search() {
      searchText = field.value;
      const keys = searchText.split(/\s+/).map(flatten).filter(Boolean);
      const hits = keys.length ? [...searchable].filter(([,text]) => keys.every(k => text.includes(k))) : [];
      status.textContent = !keys.length ? '可用空格组合关键词。搜索只在本页进行。' : hits.length ?
        '找到 ' + hits.length + ' 个题次，点题干回到原卷。' : '没有找到，试试更短的关键词。';
      results.replaceChildren();
      for (const [id] of hits) {
        const q = bank.get(id);
        const b = button('',() => openTrack('paper/'+q.paper.id,id),'menu-line hit');
        b.append(el('small',short(q)),el('span',q.q.length > 90 ? q.q.slice(0,90)+'…' : q.q));
        results.append(b);
      }
    }
    field.value = searchText;
    field.oninput = search;
    search();
    field.focus();
  }
  // Browsing this table does not grade, move a cursor or mark a solution as seen.
  function answerTable(menu, initialFilter) {
    const rows = [...bank.values()];
    const label = el('label','选择题源','answer-filter');
    const filter = el('select');
    filter.id = 'answer-filter';
    const count = el('p');
    count.id = 'answer-count';
    count.setAttribute('role','status');
    const output = el('div');
    output.id = 'answer-list';
    function option(value,title) {
      const opt = el('option',title);
      opt.value = value;
      filter.append(opt);
    }
    const refs = rows.filter(isReference);
    const originals = refs.filter(q => !q.paper.extra);
    const disputed = refs.filter(q => q.proof === 'dispute');
    const collections = new Map([['all',rows],['review',refs]]);
    option('all','全部答案 · 按原卷题号');
    option('review','参考答案与分歧题 · '+refs.length);
    if (originals.length && originals.length < refs.length) {
      collections.set('original',originals);
      option('original','只看原卷参考答案 · '+originals.length);
    }
    if (disputed.length) {
      collections.set('dispute',disputed);
      option('dispute','只看课件分歧题 · '+disputed.length);
    }
    for (const p of data.papers) option(p.id,p.short+' · '+p.items.length+' 题');
    filter.value = initialFilter === 'original' && refs.length === originals.length ? 'review' : initialFilter;
    if (!filter.value) filter.value = 'all';
    label.append(filter);
    menu.append(label,count,output);
    function renderTable() {
      const selected = filter.value;
      const list = collections.get(selected) || rows.filter(q => q.paper.id === selected);
      const frag = document.createDocumentFragment();
      let previous;
      for (const q of list) {
        if (q.paper !== previous) {
          previous = q.paper;
          const title = q.paper.title.includes(' 章节测验 · ') ?
            q.paper.short+' · '+q.paper.title.split(' · ').pop() : q.paper.title;
          frag.append(el('h3',title));
        }
        const block = el('article',undefined,'answer-row');
        const bar = el('div',undefined,'answer-line');
        const jump = button(q.n+' · 原题 ›',() => openTrack('paper/'+q.paper.id,q.id),'answer-jump');
        jump.setAttribute('aria-label','回到'+origin(q));
        bar.append(jump,el('small',sourceLabel(q)+(isReference(q) ? ' · 自核' : '')));
        block.append(bar,el('p',q.q,'answer-question'),el('div',solutionFor(q) || '缺少答案，暂不判分。','answer-value'));
        if (q.alternate) block.append(el('p',q.alternate,'answer-alt'));
        if (q.o || annotation(q) || q.link || peerHref(q) || q.context) {
          const fold = el('details');
          fold.append(el('summary',q.o ? '原选项与依据' : q.context ? '原材料与依据' : '核对依据'));
          if (q.context) fold.append(el('p',q.context));
          if (q.o) {
            const choices = el('ol',undefined,'answer-options');
            choices.type = 'A';
            for (const option of q.o) choices.append(el('li',option));
            fold.append(choices);
          }
          if (annotation(q)) fold.append(el('p',annotation(q)));
          if (peerHref(q)) {
            const peer = el('a',peerLabel(q));
            peer.href = peerHref(q);
            fold.append(peer);
          }
          if (q.link) {
            const link = el('a',q.link[0]+' ↗');
            link.href = q.link[1];
            link.rel = 'noreferrer';
            fold.append(link);
          }
          block.append(fold);
        }
        frag.append(block);
      }
      output.replaceChildren(frag);
      count.textContent = list.length + ' 个题次。查表不计进度。点题号可回原题，自核项保留依据。';
      picker.scrollTop = 0;
    }
    filter.onchange = renderTable;
    renderTable();
  }
  function openAnswers(value) {
    cancel();
    menuView('answers',value);
    if (!picker.open) picker.showModal();
    picker.scrollTop = 0;
  }
  function menuView(view, value) {
    $('pick-title').textContent = view === 'answers' ? '答案表' : '选卷与跳题';
    $('tabs').hidden = view === 'answers';
    for (const b of $('tabs').children) b.setAttribute('aria-pressed',String(b.dataset.view === view));
    const menu = $('menu');
    menu.replaceChildren();
    const row = (label,total,action,active) => {
      const b = button('',action,'menu-line');
      b.append(el('span',label),el('small',total+' 题'));
      if (active) b.setAttribute('aria-current','true');
      menu.append(b);
    };
    if (view === 'answers') answerTable(menu,value);
    else if (view === 'find') findQuestion(menu);
    else if (view === 'sheet') {
      menu.append(el('p','按当前练习顺序跳题。空白表示尚未核对。'));
      const groups = track === 'plan' ? data.rounds : [{items:list, title:'本组'}];
      let i = 0;
      for (const g of groups) {
        const grid = el('div',undefined,'sheet');
        for (const [local,id] of g.items.entries()) {
          const index = i++, q = bank.get(id), family = keyOf(q);
          const b = button(String(local+1),() => { picker.close(); move(index); });
          b.title = short(q);
          if (current?.id === id) b.setAttribute('aria-current','true');
          const status = wrong.has(family) ? 'wrong' : records.get(family);
          if (status) {
            b.dataset.state = status;
            b.append(el('small',({right:'答对',assisted:'提示',look:'已看',wrong:'待练',read:'已读'})[status]));
          }
          b.setAttribute('aria-label', short(q) + ' ' + (labels[status] || '未核对'));
          grid.append(b);
        }
        menu.append(el('h3',g.title), grid);
      }
    } else if (view === 'papers') {
      menu.append(el('p','按原顺序练习。重复题共享标记与错题记录，选项保留各卷顺序。'));
      for (const extra of [false,true]) {
        menu.append(el('h3', extra ? '教师资料' : '学习通原卷'));
        for (const p of data.papers.filter(p => Boolean(p.extra) === extra)) {
          const name = 'paper/'+p.id;
          row(p.title,p.items.length,() => openTrack(name),track === name);
        }
      }
    } else {
      menu.append(el('p',data.note));
      row('答案表 · 按原卷查看',bank.size,() => {
        openAnswers('all');
        $('answer-filter').focus();
      },false);
      if (track !== 'plan') menu.append(button('回到上次的速刷位置', () => openTrack('plan'),'menu-line'));
      if (tracks.has('class')) row('课堂题型 · 四种都练',tracks.get('class').length, () => openTrack('class'),track === 'class');
      if (tracks.has('example')) row('老师举例 · 评估方法',tracks.get('example').length, () => openTrack('example'),track === 'example');
      if (tracks.has('slides')) row('全部课件练习',tracks.get('slides').length, () => openTrack('slides'),track === 'slides');
      if (tracks.has('contrast')) row('同题干换选项 · ' + variants.size/2 + ' 组',variants.size,
        () => openTrack('contrast'),track === 'contrast');
      if (tracks.has('single')) {
        menu.append(el('h3','按题型 · 含专题测验'));
        for (const [key,label] of Object.entries(types)) {
          if (tracks.has(key)) row(label,tracks.get(key).length,() => openTrack(key),track === key);
        }
      }
      for (const extra of [false,true]) {
        menu.append(el('h3',extra ? '教师资料' : '学习通 · 去重 ' + originalCount + ' 题'));
        for (const g of data.rounds.filter(g => Boolean(g.extra) === extra)) {
          row(g.title,g.items.length,() => openTrack('plan',g.items[0]),track === 'plan' && g.items.includes(current?.id));
        }
      }
    }
    picker.scrollTop = 0;
    if (view === 'sheet') menu.querySelector('[aria-current=true]')?.scrollIntoView({block:'center',behavior:'instant'});
  }
  for (const [name,label] of Object.entries(tabs)) {
    const b = button(label, () => menuView(name));
    b.dataset.view = name;
    $('tabs').append(b);
  }
  $('pick').onclick = () => { cancel(); menuView('plan'); picker.showModal(); };
  $('answers-open').onclick = () => openAnswers(current?.paper.id || 'all');
  $('close').onclick = () => picker.close();
  picker.onclick = event => {
    if (event.target !== picker) return;
    const box = picker.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) picker.close();
  };
  $('star').onclick = () => {
    cancel();
    if (!current) return;
    const key = keyOf(current);
    if (marked.has(key)) marked.delete(key);
    else marked.set(key,current.id);
    refreshCounters();
    save();
  };
  $('draft').oninput = () => { if (current) getDraft().text = $('draft').value; };
  $('prev').onclick = () => move(pos-1);
  $('next').onclick = () => move(pos+1);
  $('check').onclick = compare;
  $('reveal').onclick = revealOrReset;
  $('wrong').onclick = () => openTrack('wrong');
  $('marked').onclick = () => openTrack('marked');
  $('back').onclick = () => openTrack('plan');
  $('focus-set').textContent = ({psych:'课堂题型',premed:'课件原题',xigai:'标注填空'})[data.course];
  $('focus-set').onclick = () => {
    if (data.course === 'xigai') location.href = './quiz.html#fill';
    else openTrack(data.course === 'psych' ? 'class' : 'slides');
  };
  $('auto').onchange = () => { cancel(); save(); };
  $('read').onchange = () => {
    cancel();
    if (current && $('read').checked) reveal(false);
  };
  document.addEventListener('visibilitychange',cancel);
  document.addEventListener('pointerdown',cancel,true);
  window.addEventListener('keydown',e => {
    if (!current || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || picker.open ||
        !$('preferences').hidden || e.target.closest('input, textarea, select, [contenteditable]')) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault(); move(pos + (e.key === 'ArrowLeft' ? -1 : 1));
    } else if (/^[a-e]$/i.test(e.key)) {
      e.preventDefault(); select(e.key.toUpperCase());
    } else if (e.key === 'Enter' && !e.target.closest('a,button,summary')) {
      e.preventDefault();
      const d = getDraft();
      if (['ok','shown'].includes(d.status)) move(pos+1);
      else if (!$('check').hidden && d.choices && !d.status) compare();
      else reveal();
    }
  });
  for (const link of typeLinks) {
    link.addEventListener('click',event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openTrack(link.dataset.track);
    });
  }
  load();
  const requested = new URLSearchParams(location.search);
  const paper = 'paper/' + requested.get('paper');
  const target = tracks.has(paper) ? paper : requested.get('set');
  if (tracks.has(target)) {
    track = target;
    const id = requested.get('paper') + ':' + requested.get('n');
    if (tracks.has(paper) && tracks.get(paper).includes(id)) cursors.set(paper,id);
    // Persist the selected source locally. Reloading should resume at the new question.
    try { history.replaceState(null,'',location.pathname); } catch {}
  }
  openTrack(track,null,false);
  const remembered = cursors.get('plan');
  if (!remembered || !steps.has(remembered)) cursors.set('plan',initial);
  if (requested.has('answers')) {
    openAnswers(requested.get('answers'));
    picker.addEventListener('close',() => {
      try { history.replaceState(null,'',location.pathname); } catch {}
    },{once:true});
  }
})();
