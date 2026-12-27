(() => {
  'use strict';
  const root = document.getElementById('video');
  const get = name => document.getElementById('v-' + name);
  const all = JSON.parse(document.getElementById('video-data').textContent);
  const byId = new Map(all.flatMap(g => g.items).map(q => [q.id, q]));
  const only = get('only');
  let groups, questions, cursors;
  const jump = get('jump'), status = get('status'), answer = get('answer');
  const fields = [get('insured'), get('paid')];
  const key = 'study-desk:premed:video:1';
  const guide = root.dataset.guide;
  const node = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
  };
  function route(wantSingles) {
    only.checked = wantSingles;
    // The two opening rounds include calculation and recall. In choice mode
    // their five MCQs fit in one round without a one-question interruption.
    groups = all;
    if (wantSingles) {
      const intro = {title:all[0].title, items:all.slice(0,2).flatMap(g=>g.items)};
      groups = [intro, ...all.slice(2)].map(g => ({title:g.title, items:g.items.filter(q=>q.options)}))
        .filter(g=>g.items.length);
    }
    questions = groups.flatMap(g => g.items);
    jump.replaceChildren();
    for (const group of groups) {
      const section = document.createElement('optgroup');
      section.label = group.title;
      for (const q of group.items) section.append(new Option(q.title + ' · ' + q.at, q.id));
      jump.append(section);
    }
    const cursor = wantSingles ? cursors.single : cursors.all;
    current = questions.find(q=>q.id===cursor) || questions[0];
  }

  // Never write homework progress, count a reveal as correct, or score oral recall.
  let current, marked, draft, shown, group, last, stored;
  function load() {
    let state;
    try {
      stored = localStorage.getItem(key);
      state = JSON.parse(stored);
    } catch {
      get('storage').hidden = false;
    }
    cursors = {all:state?.all, single:state?.single};
    route(state?.only === true);
    marked = new Set(Array.isArray(state?.again) ? state.again.filter(id => byId.has(id)) : []);
    draft = [0, 1].map(i => typeof state?.bill?.[i] === 'string' ? state.bill[i].slice(0,20) : '');
  }
  function save() {
    try {
      cursors[only.checked ? 'single' : 'all'] = current.id;
      stored = JSON.stringify({...cursors,only:only.checked,again:[...marked],bill:draft});
      localStorage.setItem(key, stored);
    } catch {
      get('storage').hidden = false;
    }
  }
  const activeMarks = () => questions.filter(q => marked.has(q.id)).map(q => q.id);
  function marks() {
    const yes = marked.has(current.id);
    get('mark').setAttribute('aria-pressed', String(yes));
    get('mark').textContent = yes ? '取消稍后练' : '稍后练';
    const count = activeMarks().length;
    get('review').hidden = !count;
    get('review').textContent = '回练 ' + count + ' 项';
  }
  function mark(yes) {
    if (yes) marked.add(current.id);
    else marked.delete(current.id);
    marks();
    save();
  }
  function focusAt(el) {
    el.focus({preventScroll:true});
    const box = el.getBoundingClientRect();
    const top = document.querySelector('.desk-topbar')?.getBoundingClientRect().bottom || 0;
    const actions = root.querySelector('.v-actions');
    const bottom = actions.getBoundingClientRect().bottom;
    if (el === answer && box.top >= top && bottom - box.top < innerHeight - top - 16) {
      if (bottom > innerHeight - 12) window.scrollBy(0,bottom - innerHeight + 12);
    } else if (box.top < top || box.bottom > innerHeight) el.scrollIntoView({block:'start'});
  }
  function go(q) {
    current = q;
    save();
    render();
    focusAt(get('prompt'));
    if (root.getBoundingClientRect().top < 0) root.scrollIntoView({block:'start'});
  }
  function render() {
    const q = current;
    group = groups.find(g => g.items.includes(q));
    const position = group.items.indexOf(q) + 1;
    last = position === group.items.length;
    jump.value = q.id;
    get('count').textContent = '换题 ' + position + '/' + group.items.length + ' ⌄';
    get('source').textContent = q.at + ' · ' + q.label;
    get('count').title = group.title;
    get('given').hidden = !q.given;
    get('given').textContent = q.given || '';
    get('prompt').textContent = q.prompt;
    const options = get('options');
    options.replaceChildren();
    options.hidden = !q.options;
    (q.options || []).forEach((option,i) => {
      const letter = 'ABCDE'[i];
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'flow-opt';
      const badge = node('span',letter);
      badge.className = 'flow-opt-key';
      choice.append(badge,node('span',option));
      choice.onclick = () => { if (!shown) reveal(letter); };
      options.append(choice);
    });
    get('bill').hidden = !q.amounts;
    get('bill').querySelector('button').hidden = false;
    fields.forEach((input,i) => {
      input.value = draft[i];
      input.removeAttribute('aria-invalid');
    });
    const rows = get('rows');
    rows.replaceChildren();
    rows.hidden = !q.table;
    for (const [title, body] of q.table || []) {
      const detail = document.createElement('details');
      detail.append(node('summary',title),node('p',body));
      rows.append(detail);
    }
    shown = false;
    answer.replaceChildren();
    answer.hidden = get('retry').hidden = get('end').hidden = true;
    get('show').hidden = false;
    get('show').classList.toggle('v-primary', !q.options && !q.amounts && !q.table);
    get('show').textContent = q.table ? '全部展开' : q.amounts ? '看算式' : '看答案';
    get('next').classList.remove('v-primary');
    get('next').textContent = q === questions.at(-1) ? '回到开头' : last ? '下一组' : '跳过';
    status.textContent = '';
    marks();
    get('body').hidden = false;
  }

  function reveal(pick) {
    if (shown) return;
    const q = current;
    shown = true;
    save();
    if (q.options) {
      [...get('options').children].forEach((btn,i) => {
        const id = 'ABCDE'[i];
        btn.setAttribute('aria-disabled','true');
        if (id === q.key) btn.classList.add('is-correct');
        else if (id === pick) btn.classList.add('is-miss');
      });
      if (pick) {
        mark(pick !== q.key);
        status.textContent = pick === q.key ? '选对了。' :
          '你选了 ' + pick + ' · ' + q.options[pick.charCodeAt(0)-65] + '。已放入稍后练。';
      }
    }
    if (q.table) {
      for (const detail of get('rows').children) detail.open = true;
    }
    if (q.amounts) {
      get('bill').querySelector('button').hidden = true;
      fields.forEach(input => input.removeAttribute('aria-invalid'));
      status.textContent = pick === 'checked' ? '两笔金额都对。' : '';
      if (pick === 'checked') mark(false);
      answer.append(node('strong','医保报销 ' + q.amounts[0] + ' 元，个人自付 ' + q.amounts[1] + ' 元。'));
      const ol = document.createElement('ol');
      for (const step of q.steps) ol.append(node('li',step));
      answer.append(ol);
    } else if (q.answer) {
      answer.append(node('strong',q.answer));
    }
    if (q.why) answer.append(node('p',q.why));
    if (q.note) answer.append(node('p',q.note));
    if (q.source) answer.append(node('small',q.source));
    const links = document.createElement('div');
    links.className = 'v-related';
    function link(label, url) {
      const a = node('a',label);
      a.href = url;
      a.rel = 'noreferrer';
      links.append(a);
    }
    link('对照讲解',guide + '#topic-' + q.topic);
    if (q.query) link(q.match ? '对照换序原题' : '做配套原题',root.dataset.base + 'rapid.html?' + q.query);
    if (q.id === 'iron-source') link('月龄有出入的一题',guide + '#infant-check');
    for (const [name,url] of q.links || []) link(name,url);
    answer.append(links);
    answer.hidden = false;
    get('retry').hidden = false;
    get('show').hidden = true;
    get('next').classList.add('v-primary');
    if (!last) get('next').textContent = '下一题 →';
    else {
      const next = groups[groups.indexOf(group)+1];
      get('end').hidden = false;
      get('end').textContent = next ? '这组到这里。下一组是「' + next.title + '」，也可以转去练原题。' :
        only.checked ? '已到视频单选末尾。取消勾选「只练单选」，可接着练计算和回忆题。' :
          '已到视频练习末尾。可回练标记项，或接着做学习通原题。';
    }
    if (!q.table) focusAt(answer);
    else focusAt(get('prompt'));
  }
  function yuan(raw) {
    const text = raw.normalize('NFKC').trim();
    const m = text.match(/^(\d{1,8}|\d{1,3}(?:,\d{3}){1,2})(?:\.(\d{1,6}))?\s*(万)?元?$/);
    if (!m) return null;
    // Convert decimal text exactly. Do not round a near miss into a correct answer.
    const fraction = m[2] || '', shift = m[3] ? 4 : 0;
    if (/[1-9]/.test(fraction.slice(shift))) return NaN;
    return Number(m[1].replaceAll(',','') + fraction.slice(0,shift).padEnd(shift,'0'));
  }
  fields.forEach((input,i) => {
    input.addEventListener('input',() => {
      draft[i] = input.value;
      const caret = input.selectionStart;
      if (shown) {
        render();
        input.setSelectionRange(caret,caret);
      }
      fields.forEach(field => field.removeAttribute('aria-invalid'));
      status.textContent = '';
      save();
    });
  });
  get('bill').onsubmit = event => {
    event.preventDefault();
    if (!current.amounts || shown) return;
    for (const [i,input] of fields.entries()) {
      const value = yuan(input.value);
      if (value === current.amounts[i]) continue;
      input.setAttribute('aria-invalid','true');
      if (value === null) {
        status.textContent = '请填' + (i ? '个人自付' : '医保报销') + '金额，可用元或万元。';
      } else {
        mark(true);
        status.textContent = i ? '医保报销已对。自付用总费用减去报销额。' :
          '先看报销。扣起付线后，把余额和例题的封顶线比较，再乘 70%。';
      }
      input.focus();
      return;
    }
    reveal('checked');
  };
  get('show').onclick = () => reveal();
  get('retry').onclick = () => {
    if (current.amounts) draft = ['',''];
    go(current);
  };
  get('mark').onclick = () => mark(!marked.has(current.id));
  get('next').onclick = () => go(questions[questions.indexOf(current)+1] || questions[0]);
  get('review').onclick = () => {
    const ids = activeMarks();
    if (!ids.length) return;
    go(byId.get(ids[(ids.indexOf(current.id)+1)%ids.length]));
  };
  jump.onchange = () => { if (byId.has(jump.value)) go(byId.get(jump.value)); };
  only.onchange = () => {
    const single = only.checked;
    cursors[single ? 'all' : 'single'] = current.id;
    if (single && !cursors.single && current.options) cursors.single = current.id;
    route(single);
    save();
    render();
    status.textContent = single ? '只练视频里的单选。取消勾选可接回原位置。' : '已回到全部视频题。';
  };
  load();
  const url = new URL(location.href);
  const target = byId.get(url.searchParams.get('video'));
  if ((target || url.searchParams.get('mode') === 'single') && !guide) {
    route(url.searchParams.get('mode') === 'single' && (!target || Boolean(target.options)));
    if (target) current = target;
    save();
    url.searchParams.delete('video');
    if (url.searchParams.get('mode') === 'single') url.searchParams.delete('mode');
    try { history.replaceState(history.state,'',url); } catch {}
  }
  render();
  function sync() {
    if (root.contains(document.activeElement) && document.activeElement.matches('input,select')) return;
    try {
      if (localStorage.getItem(key) === stored) return;
    } catch { return; }
    load();
    render();
  }
  window.addEventListener('pageshow',sync);
  window.addEventListener('storage',event => { if (event.key === key || !event.key) sync(); });
})();
