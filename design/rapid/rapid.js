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
  const supplement = document.body.dataset.rapidArea === 'supplement';
  const onPage = q => Boolean(q.paper.extra) === supplement;
  const isChapter = q => /^c[0-9]+$/.test(q.paper.id);
  const lane = q => q.paper.extra ? 'supplement' : isChapter(q) ? 'chapters' : 'original';
  function anchor(label, href, cls) {
    const a = el('a',label,cls);
    a.href = href;
    return a;
  }
  function peerHref(q) {
    if (data.course === 'psych' && /^(?:zt|ch)[\w-]+$/.test(q.peer || '')) return '../psych/practice.html#' + q.peer;
    return '';
  }
  const origin = q => q.paper.title + ' · ' + (/章|^P/.test(q.n) ? q.n : '第 ' + q.n + ' 题');
  const short = q => q.paper.short + ' · ' + q.n;
  const bank = new Map(), cousins = new Map(), tracks = new Map(), steps = new Map();
  const groups = new Map();
  // A lecture route reuses existing originals. Do not change their full-plan positions.
  const focusSteps = new Map(), focusFamilies = new Set(), lectures = new Map();
  const stepsFor = name => name === 'focus' ? focusSteps : steps;
  const lectureHref = card => './index.html#topic-' + card.id;
  const lectureLink = card => anchor('讲解\u00a0·\u00a0'+card.at.replace(' ','\u00a0')+'\u00a0→',lectureHref(card));
  // Preserve complete shared-option sets and case subquestions, even at a group boundary.
  function splitRound(round) {
    const out = [];
    let range = [];
    for (const id of round.items) {
      const q = bank.get(id), last = bank.get(range.at(-1));
      if (range.length >= 10 && !(q.group && q.paper === last.paper && q.group === last.group)) {
        out.push(range);
        range = [];
      }
      range.push(id);
    }
    if (range.length) out.push(range);
    if (out.length > 1 && out.at(-1).length < 4) {
      const prev = out.at(-2), tail = out.at(-1);
      const cut = Math.ceil((prev.length + tail.length) / 2);
      if (cut < prev.length && !bank.get(prev[cut]).group) tail.unshift(...prev.splice(cut));
    }
    return out.map((items,i) => ({items,title:round.title, part:out.length > 1 ? i+1 : 0}));
  }
  function guided(name, rounds) {
    const pieces = rounds.flatMap(splitRound);
    if (!pieces.length) return;
    groups.set(name,pieces);
    tracks.set(name,pieces.flatMap(g => g.items));
    for (const g of pieces) g.items.forEach((id,index) => stepsFor(name).set(id,{round:g, index, name}));
  }
  function indexLectures() {
    const node = $('teacher-focus');
    if (!node || supplement) return;
    const {rounds,cards} = JSON.parse(node.textContent);
    const byId = new Map();
    for (const card of cards) {
      if (!/^[a-z-]+$/.test(card.id) || !card.at || !card.point) throw Error();
      for (const id of card.items) {
        const q = bank.get(id);
        if (!q || lane(q) !== 'original' || !canGrade(q) || byId.has(keyOf(q))) throw Error();
        byId.set(keyOf(q),card);
      }
    }
    const ids = rounds.flatMap(r => r.items);
    if (!ids.length || ids.some(id => !bank.has(id) || !byId.get(keyOf(bank.get(id)))?.items.includes(id))) throw Error();
    const keys = new Set(ids.map(id => keyOf(bank.get(id))));
    if (keys.size !== ids.length) throw Error();
    guided('focus',rounds);
    for (const [key,card] of byId) lectures.set(key,card);
    for (const key of keys) focusFamilies.add(key);
  }
  const variants = new Map();
  const types = {single:'单选', multi:'多选', fill:'填空', judge:'判断'};
  const typeLinks = document.querySelectorAll('.desk-segment [data-track]');
  let data;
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
      if (onPage(bank.get(list[0]))) tracks.set('paper/' + p.id, list);
    }
    for (const id of cousins.keys()) if (!bank.has(id)) throw Error();
    const order = data.rounds.flatMap(r => r.items);
    if (new Set(order.map(id => keyOf(bank.get(id)))).size !== cousins.size || order.length !== cousins.size) throw Error();
    for (const r of data.rounds) {
      if (r.items.some(id => lane(bank.get(id)) !== lane(bank.get(r.items[0])) ||
          Boolean(bank.get(id).paper.extra) !== Boolean(r.extra))) throw Error();
    }
    const main = data.rounds.filter(r => lane(bank.get(r.items[0])) === 'original');
    const chapters = data.rounds.filter(r => lane(bank.get(r.items[0])) === 'chapters');
    const extra = data.rounds.filter(r => r.extra);
    if (supplement) {
      // The first classroom exercise is followed by selected terms and cases. After that,
      // keep slide choices ahead of open questions, then the remaining source documents.
      const focus = extra.filter(r => r.focus).map(r =>
        r.example ? r : {...r, title:r.items[0].startsWith('terms:') ? '按题型选练 · 名词' : '按题型选练 · 案例'});
      const slides = extra.filter(r => !r.focus && r.items[0].startsWith('ppt'));
      const choice = slides.map(r => ({...r,items:r.items.filter(id => bank.get(id).o)}));
      const recall = slides.map(r => ({...r,items:r.items.filter(id => !bank.get(id).o)}));
      const more = extra.filter(r => !r.focus && !r.items[0].startsWith('ppt'));
      guided('plan',[...focus,...choice,...recall,...more]);
      const set = (key,ids) => { if (ids.length) tracks.set(key,ids); };
      set('example',focus.filter(r => r.example).flatMap(r => r.items));
      set('class',focus.flatMap(r => r.items));
      set('choices',choice.flatMap(r => r.items));
      set('slides',[...bank.keys()].filter(id => id.startsWith('ppt')));
    } else {
      guided('plan',main);
      guided('chapters',chapters);
      try { indexLectures(); }
      catch {
        const notice = el('p','重点索引不完整，仍可按原卷练习。');
        notice.setAttribute('role','status');
        $('question').before(notice);
      }
      if (data.course === 'xigai') {
        for (const [name,type] of Object.entries(types)) {
          const ids = tracks.get('plan').filter(id => bank.get(id).type === type);
          if (ids.length) tracks.set(name,ids);
        }
      }
    }
    // A changed option can reverse a key. Keep each variant's own answer and record.
    for (const pair of data.contrasts || []) {
      if (pair.length !== 2 || pair[0] === pair[1] || pair.some(id => !cousins.has(id) || variants.has(id))) throw Error();
      const [first,second] = pair;
      variants.set(first,second);
      variants.set(second,first);
    }
    const localPairs = (data.contrasts || []).filter(pair => pair.every(id => onPage(bank.get(id))));
    if (localPairs.length) tracks.set('contrast',localPairs.flat());
    if (!tracks.get('plan')?.length) throw Error();
  }
  try { indexData(); }
  catch {
    $('error').hidden = false;
    ['pick','auto','read','wrong','marked','answers-open'].forEach(id => $(id).disabled = true);
    return;
  }

  const requested = new URLSearchParams(location.search);
  const mainPath = '../'+data.course+'/rapid.html';
  const extraPath = '../supplement/'+data.course+'.html';
  const otherPath = supplement ? mainPath : extraPath;
  const directory = '../supplement/index.html#'+data.course;
  const projectPapers = data.papers.filter(p => Boolean(p.extra) === supplement);
  const projectRows = [...bank.values()].filter(onPage);
  // Use a single destination for mixed and old deep links. A valid paper takes
  // precedence over an answer filter, which in turn precedes a practice mode.
  const requestedSource = ['paper','answers'].map(key =>
    data.papers.find(p => p.id === requested.get(key))).find(Boolean);
  const mode = requested.get('set');
  const requestedFilter = requested.get('answers');
  let destination = supplement;
  if (requestedSource) destination = Boolean(requestedSource.extra);
  else if (requestedFilter === 'dispute' && data.course !== 'xigai') destination = true;
  else if (requestedFilter === 'original') destination = false;
  else if (['slides','class','example','choices'].includes(mode)) destination = true;
  else if (['chapters','single','multi','judge','fill','focus'].includes(mode)) destination = false;
  if (destination !== supplement) {
    location.replace(otherPath + location.search + location.hash);
    return;
  }
  const legacyKey = 'study-desk:rapid:' + data.course + ':1';
  const storeKey = 'study-desk:rapid:' + data.course + ':' + document.body.dataset.rapidArea + ':2';
  const mainCount = tracks.get('plan').length;
  const intro = {
    xigai:'先试 10 道期中单选，再做作业多选、判断和填空。两份作业选项换过顺序，按选项文字记。还有时间再接期中其余单选。',
    psych:'先做 10 道共用备选，再做期中与章测重现的 7 题。回练错题后可试老师的 4 段原例，想多练再接其余单选和章测。',
    premed:'先练跨卷重现的 31 题，回练错题。有时间再接期中其余题和作业。'
  };
  const extraIntro = {
    xigai:'从“半条被子”开始，读一段材料，回想它讲了怎样的党群关系，再核对课堂活动表。',
    psych:'先辨认老师举例的 4 段评估方法，再按需练 12 条名词和 9 个案例小问。其后是课件选择题与其他资料。',
    premed:'先练环境卫生与食物营养的课件选择题。想多练时，再看思考题与案例。'
  };
  const chapterIntro = data.course === 'psych' ?
    '从心理学基础和主要流派开始。练习跳过与期中重复的 7 题，按原卷可查全部。' :
    '按学习通的专题一、二、四、五、六练习。可以从“选卷与跳题”直接选专题。';
  function showRoute() {
    const chapter = home === 'chapters';
    const count = tracks.get(home).length;
    if (tracks.has('focus')) {
      const active = home === 'focus';
      $('lectures-switch').textContent = active ? '返回全部原题' : '练老师重点';
      if (active) {
        $('plan-note').textContent = '先做 10 题，七章都能练到。答完看对应讲解，想继续就做下一组，也可以跳到薄弱章节。';
        $('coverage').textContent = '老师重点';
        $('inventory').textContent = '从五份原卷选出 '+count+' 题。与全部原题共享答题记录，分开续做。错题和标记只显示本路线内的题。';
        document.body.dataset.deskTitle = '老师重点';
        return;
      }
    }
    $('plan-note').textContent = chapter ? chapterIntro : (supplement ? extraIntro : intro)[data.course];
    $('coverage').textContent = chapter ? '章测选练' : supplement ? '补充选练' :
      ({xigai:'期中与作业', psych:'期中卷', premed:'先练重复题'})[data.course];
    $('inventory').textContent = supplement ?
      '按资料查找保留 '+projectRows.length+' 个题次。跳过与原卷或其他资料重复的题后，顺序练习共 '+count+' 题。单独记录进度。' :
      (chapter ? '章测选练共 '+count+' 题。' : '原题主线共 '+mainCount+' 题，每组约 10 题。')+
      '随时可以停。查原卷时保留原题号和选项顺序。';
    document.body.dataset.deskTitle = chapter ? '章测选练' : supplement ? '补充练习' : '原题速刷';
    const switcher = $('path-actions').querySelector('[data-switch]');
    if (switcher) switcher.textContent = chapter ? '回到原题主线' : '选练章测';
  }
  const planLabel = supplement ? '回到补充练习' : '回到主线';
  $('back').textContent = planLabel;
  if (supplement) {
    $('links').append(anchor('补充目录',directory),anchor('回原题速刷',mainPath));
  } else {
    $('links').append(anchor('补充练习',directory));
    for (const [label,href] of data.links) {
      if (!href.includes('?set=example')) $('links').append(anchor(label,href));
    }
  }

  // Persist IDs and outcome types only. Drafts and selected letters live in this tab.
  let track = 'plan', home = 'plan', list = [], pos = 0, current = null, timer = 0;
  const cursors = new Map(), records = new Map(), wrong = new Map(), marked = new Map(), drafts = new Map();
  const familyOnPage = new Set(projectRows.map(keyOf));
  // The sequence may use the midterm version even when the canonical ID is a homework item.
  const planned = new Map([...steps.keys()].map(id => [keyOf(bank.get(id)),id]));
  const scopeOf = q => isChapter(q) ? 'chapters' : 'plan';
  function recordIds(map, ids) {
    if (!Array.isArray(ids)) return;
    for (const id of ids) {
      const q = bank.get(id);
      if (q && onPage(q) && (map !== wrong || canGrade(q))) map.set(keyOf(q), id);
    }
  }
  function load() {
    let saved, legacy = false;
    try {
      const scoped = localStorage.getItem(storeKey);
      legacy = !scoped;
      saved = JSON.parse(scoped || localStorage.getItem(legacyKey) || '{}');
    }
    catch { $('storage').hidden = false; }
    if (!saved || typeof saved !== 'object') return;
    recordIds(wrong, saved.wrong);
    recordIds(marked, saved.marked);
    // Migrate from the former single queue by exact ID. Never consume the other
    // project's state on its behalf, even when the old view was a supplementary paper.
    for (const [id,state] of Object.entries(saved.records || {})) {
      const item = bank.get(id);
      if (!item || !Object.hasOwn(labels,state)) continue;
      const key = keyOf(item);
      if (!familyOnPage.has(key)) continue;
      const q = bank.get(wrong.get(key) || marked.get(key)) || item;
      if (legacy && !onPage(q) && !(planned.has(key) && !supplement)) continue;
      if (state === 'wrong' && !wrong.has(key)) continue;
      if (['right','assisted','wrong'].includes(state) && !canGrade(q)) continue;
      if (id === key || !records.has(key)) records.set(key,state);
    }
    for (const [name,id] of Object.entries(saved.cursors || {})) {
      const q = bank.get(id);
      if (!q) continue;
      const scheduled = planned.get(keyOf(q));
      if (name === 'plan' && legacy) {
        if (scheduled) cursors.set(steps.get(scheduled).name,scheduled);
      } else if (onPage(q)) {
        cursors.set(name,groups.has(name) && name !== 'focus' ? scheduled || id : id);
      }
    }
    if (legacy) {
      const previous = bank.get(saved.cursors?.[saved.track]);
      if (previous && onPage(previous) && saved.track !== 'plan') {
        const id = planned.get(keyOf(previous)), route = steps.get(id)?.name;
        if (route && !cursors.has(route)) cursors.set(route,id);
      }
      for (const name of groups.keys()) {
        if (name === 'focus') continue;
        const path = tracks.get(name);
        if (!cursors.has(name)) cursors.set(name,path.find(id => !records.has(keyOf(bank.get(id)))) || path.at(-1));
      }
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
    const wrongCount = queue('wrong').length, markCount = queue('marked').length;
    $('wrong').textContent = '错题回练 ' + wrongCount;
    $('wrong').disabled = !wrongCount;
    $('marked').textContent = '已标记 ' + markCount;
    $('marked').disabled = !markCount;
    $('back').hidden = track === 'plan';
    $('back').textContent = home === 'focus' ? (track === 'focus' ? '全部原题' : '回到重点') :
      home === 'chapters' && track !== 'chapters' ? '回到章测' : planLabel;
    $('record').textContent = current ? labels[records.get(keyOf(current))] || '' : '';
    if (!current) return;
    const active = marked.has(keyOf(current));
    $('star').setAttribute('aria-pressed',String(active));
    $('star').querySelector('span').textContent = active ? '已标记' : '标记';
  }
  function cancel() { clearTimeout(timer); }
  function queue(name) {
    if (name === 'wrong' || name === 'marked') {
      return [...(name === 'wrong' ? wrong : marked).values()].filter(id =>
        home === 'focus' ? focusFamilies.has(keyOf(bank.get(id))) : scopeOf(bank.get(id)) === home);
    }
    if (name === 'unseen') return tracks.get(home).filter(id => !records.has(keyOf(bank.get(id))));
    return tracks.get(name) || [];
  }
  function openTrack(name, id, focus = true) {
    const items = queue(name);
    track = items.length ? name : home;
    list = items.length ? items : tracks.get(track);
    if (tracks.has(track)) home = track === 'focus' ? 'focus' : scopeOf(bank.get(list[0]));
    const route = track === 'wrong' || track === 'marked' || track === 'unseen' ? home : track;
    const suffix = route === 'plan' ? '' : route.startsWith('paper/') ?
      '?paper='+encodeURIComponent(route.slice(6)) : '?set='+encodeURIComponent(route);
    showRoute();
    try {
      history.replaceState(null,'',location.pathname+suffix);
      const visit = window.StudyDeskShell?.getLastVisit?.();
      if (visit?.pageId === document.body.dataset.deskPage) {
        localStorage.setItem('study-desk:last-visit:v3',JSON.stringify({
          ...visit,title:document.body.dataset.deskTitle,href:location.href
        }));
      }
    } catch {}
    for (const link of typeLinks) {
      if (link.dataset.track === track) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    if (track === 'wrong') for (const value of list) drafts.delete(value);
    const start = list.indexOf(id || cursors.get(track));
    if ($('picker').open) $('picker').close();
    move(Math.max(0,start), focus);
  }
  function titleHere() {
    if (groups.has(track)) {
      const g = stepsFor(track).get(current.id).round;
      return g.title + (g.part ? ' · 第'+g.part+'组' : '');
    }
    if (Object.hasOwn(types,track)) return '主线 · ' + types[track];
    return ({wrong:'错题回练', marked:'已标记', unseen:'尚未核对', class:'原例与题型选练',
      example:'课堂原例', contrast:'同题干换选项', slides:'课件原题', choices:'课件选择题'})[track] || current.paper.short;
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
    const group = groups.has(track) ? stepsFor(track).get(q.id) : null;
    if (track === 'contrast') { home = scopeOf(q); showRoute(); }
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
    const next = group && group.index+1 === group.round.items.length && stepsFor(track).get(list[pos+1]);
    show($('stop-note'),next ? '本组到这里。可以先停，或接着练「'+groupTitle(next.round)+'」'+next.round.items.length+' 题。' : '');
    if (next && track === 'focus' && group.round === groups.get(track)[0]) {
      $('stop-note').append(' ',anchor('试算老师的医保例题 →','./index.html#topic-bill'));
    }
    if (next && track === 'plan' && !supplement && data.course === 'psych' && group.round === groups.get(track)[1]) {
      $('stop-note').append(' ',anchor('老师原例 · 4 段评估方法 →', extraPath+'?set=example'));
    }
    $('origin').textContent = sourceLabel(q);
    $('evidence').textContent = '学习通 · ' + origin(q) + '。' + ({
      key:'取原卷公布的标准答案。', mark:'取平台批为正确或给满分的选项或填空。',
      match:'同题逐项对照，选项按本卷顺序显示。', doc:'按资料随题附答核对。',
      slide:'取本页练习的原标答案。', dispute:'原标、正文或题意有差异。点“看答案”对照不同口径，不计对错。',
      ref:'按所列资料自核，未见本题平台标准答案。', guide:'原件未附答案，按引用资料自核。',
      hold:'现有依据不足，暂不计对错。'
    })[q.proof];
    $('twins').replaceChildren();
    const card = lectures.get(keyOf(q));
    if (card) $('twins').append(lectureLink(card));
    for (const twin of extra) if (twin.id !== q.id) {
      $('twins').append(sourceJump('同题',twin));
    }
    if (variant) {
      $('evidence').append(' 另有一道同题干的题，选项有变。两题分别核对和记录。');
      $('twins').append(onPage(variant) ?
        button('换一版 · ' + short(variant), () => openTrack('contrast',keyOf(variant))) :
        sourceJump('换一版',variant));
    }
    if ($('read').checked && !getDraft().status) reveal(false);
    else update();
    focusQuestion(focus);
  }
  function sourceJump(label,q) {
    const source = q.paper.extra ? '补充练习' : '原卷';
    if (onPage(q)) return button((label || source)+' · '+short(q), () => openTrack('paper/'+q.paper.id,q.id));
    const to = otherPath+'?paper='+encodeURIComponent(q.paper.id)+'&n='+encodeURIComponent(q.n);
    return anchor([label,source,short(q)].filter(Boolean).join(' · '),to);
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
    const card = lectures.get(keyOf(q));
    if (shown && card) {
      const note = $('explanation');
      if (note.textContent) note.append(el('br'));
      note.hidden = false;
      note.append(card.point+' ',lectureLink(card));
      if (card.id === 'botulinum') note.append(' ',anchor('四种对照','./index.html#topic-food-table'));
    }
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
    const base = track === 'plan' ? (supplement ? '补充练习' : '主线') : track === 'chapters' ? '章测' : '这组';
    $('finish-title').textContent = base + '已到末题，可以先停在这里。';
    $('finish-detail').textContent = '独立答对 ' + count('right') + ' 题，提示后答对 ' + count('assisted') +
      ' 题，答错 ' + count('wrong') + ' 题，查看答案或依据 ' + (count('look')+count('read')) +
      ' 题，尚未核对 ' + pending + ' 题。';
    const area = $('finish-actions');
    area.replaceChildren();
    const retry = queue('wrong'), rest = queue('unseen');
    if (retry.length) area.append(button('先练错题 '+retry.length,() => openTrack('wrong',retry[0])));
    if (rest.length && (groups.has(track) || ['wrong','unseen','marked'].includes(track))) {
      area.append(button('继续未核对题',() => openTrack('unseen',rest[0])));
    }
    const classroom = supplement && ['class','example'].includes(track);
    if (track === 'focus') {
      area.append(anchor('按章看讲解','./index.html#teacher'),button('返回全部原题',() => openTrack('plan')));
    } else if (track === 'plan' && !supplement) {
      if (data.course === 'psych') area.append(anchor('老师原例 · 4 段',extraPath+'?set=example'));
      if (tracks.has('chapters')) area.append(button('接着练章测', () => openTrack('chapters')));
      else area.append(anchor('按需补充',directory));
    } else if (classroom) {
      area.append(anchor('回期中主线',mainPath));
      const next = tracks.get('plan')[tracks.get(track).length];
      if (next) area.append(button(track === 'example' ? '接着练名词' : '接着练课件选择题',
        () => openTrack('plan',next)));
    } else if (track === 'chapters') {
      area.append(anchor('按需补充',directory));
    } else if (track === 'plan') {
      area.append(anchor('回原题速刷',mainPath));
    }
    if (!classroom && !groups.has(track)) {
      area.append(button(home === 'focus' ? '回到重点' : home === 'chapters' ? '回到章测' : planLabel,() => openTrack(home)));
    }
    if (tracks.has(track)) area.append(button('从头再练',() => {
      for (const id of list) drafts.delete(id);
      openTrack(track,list[0]);
    }));
    area.append(button('返回末题',() => move(list.length-1)));
    refreshCounters();
    focusQuestion(true);
  }

  const picker = $('picker');
  const tabs = {plan:'练习顺序', papers:supplement ? '按资料' : '按原卷', sheet:'答题卡', find:'搜原题'};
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
    if (!searchable.size) for (const q of projectRows) {
      searchable.set(q.id,flatten([q.q,...(q.o || []),q.context || '',origin(q)].join(' ')));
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
    const rows = projectRows;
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
    const disputed = refs.filter(q => q.proof === 'dispute');
    const collections = new Map([['all',rows],['review',refs]]);
    option('all',supplement ? '全部补充答案 · 按资料' : '全部原卷答案 · 按题号');
    if (refs.length) option('review',(supplement ? '参考答案与分歧题 · ' : '原卷参考答案 · ')+refs.length);
    if (disputed.length) {
      collections.set('dispute',disputed);
      option('dispute','只看课件分歧题 · '+disputed.length);
    }
    for (const p of projectPapers) option(p.id,p.short+' · '+p.items.length+' 题');
    filter.value = initialFilter === 'original' && !supplement ? 'review' : initialFilter;
    if (!filter.value) filter.value = 'all';
    label.append(filter);
    menu.append(label,count,output,anchor(supplement ? '查原卷答案 →' : '查补充练习答案 →',otherPath+'?answers=all','answer-more'));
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
  const groupTitle = g => g.title + (g.part ? ' · 第 '+g.part+' 组' : '');
  function menuView(view, value) {
    $('pick-title').textContent = view === 'answers' ? '答案表' : '选卷与跳题';
    $('tabs').hidden = view === 'answers';
    for (const b of $('tabs').children) b.setAttribute('aria-pressed',String(b.dataset.view === view));
    const menu = $('menu');
    menu.replaceChildren();
    const row = (label,total,action,active,parent=menu) => {
      const b = button('',action,'menu-line');
      b.append(el('span',label),el('small',total+' 题'));
      if (active) b.setAttribute('aria-current','true');
      parent.append(b);
    };
    if (view === 'answers') answerTable(menu,value);
    else if (view === 'find') findQuestion(menu);
    else if (view === 'sheet') {
      menu.append(el('p','按当前练习顺序跳题。空白表示尚未核对。'));
      const shownGroups = groups.get(track) || [{items:list, title:'本组'}];
      let i = 0;
      for (const g of shownGroups) {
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
        menu.append(el('h3',groupTitle(g)), grid);
      }
    } else if (view === 'papers') {
      menu.append(el('p',supplement ? '按资料原顺序练习，包含与原卷重复的题。' : '保留原题号和选项顺序。同一原题换序时共享标记与错题记录。'));
      for (const p of projectPapers) {
        const name = 'paper/'+p.id;
        row(p.title,p.items.length,() => openTrack(name),track === name);
      }
    } else {
      const selected = home;
      const header = selected === 'focus' ? '老师重点' : selected === 'chapters' ? '章节测验' :
        supplement ? '补充练习' : data.course === 'psych' ? '期中卷' : '期中与作业';
      menu.append(el('h3',header+' · '+tracks.get(selected).length+' 题'));
      if (track !== selected) menu.append(button('回到上次的位置', () => openTrack(selected),'menu-line'));
      const sections = groups.get(selected);
      const catalog = el('details',undefined,'group-index');
      const here = stepsFor(selected).get(current?.id)?.round;
      catalog.append(el('summary',track === selected && here ? '当前 · '+groupTitle(here) : '分组跳转'));
      if (sections.length > 1) menu.append(catalog);
      for (const g of sections) {
        row(groupTitle(g),g.items.length,() => openTrack(selected,g.items[0]),track === selected && g === here,
          sections.length > 1 ? catalog : menu);
      }
      if (!supplement && data.course === 'psych') menu.append(anchor('老师原例 · 4 段评估方法 →',extraPath+'?set=example','answer-more'));
      if (sections.length > 1) menu.append(el('h3','按需练习'));
      if (tracks.has('focus')) {
        const other = selected === 'focus' ? 'plan' : 'focus';
        row(other === 'plan' ? '全部原题' : '老师重点',tracks.get(other).length,() => openTrack(other));
        menu.append(anchor('按章看讲解 →','./index.html#teacher','answer-more'));
      }
      if (tracks.has('chapters')) {
        const other = selected === 'plan' ? 'chapters' : 'plan';
        row(other === 'plan' ? '原题主线' : '章节测验',tracks.get(other).length, () => openTrack(other));
      }
      for (const [name,label] of Object.entries({example:'老师原例 · 评估方法', class:'原例与题型选练',
        choices:'课件选择题 · 去重', slides:'课件 · 按原顺序', contrast:'同题干换选项'})) {
        if (tracks.has(name)) row(label,tracks.get(name).length, () => openTrack(name),track === name);
      }
      const versions = (data.contrasts || []).map(pair => pair.map(id => bank.get(id)))
        .filter(pair => onPage(pair[0]) !== onPage(pair[1]));
      if (versions.length) {
        const compare = el('details',undefined,'group-index');
        compare.append(el('summary','原卷与补充练习换选项 · '+versions.length+' 组'));
        for (const pair of versions) {
          const line = el('div',undefined,'actions');
          line.append(...pair.map(q => sourceJump('',q)));
          compare.append(el('p',pair[0].q),line);
        }
        menu.append(compare);
      }
      if (tracks.has('single')) {
        menu.append(el('h3','主线 · 按题型'));
        for (const [key,label] of Object.entries(types)) {
          if (tracks.has(key)) row(label,tracks.get(key).length,() => openTrack(key),track === key);
        }
      }
      menu.append(button(supplement ? '查补充答案表' : '查原卷答案表',() => {
        openAnswers('all');
        $('answer-filter').focus();
      },'menu-line'));
      menu.append(anchor(supplement ? '回原题速刷 →' : '补充练习 →',supplement ? mainPath : directory,'answer-more'));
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
  $('back').onclick = () => openTrack(track === home ? 'plan' : home);
  const actions = $('path-actions');
  const addRoute = (label,name) => {
    if (tracks.has(name)) actions.append(button(label,() => openTrack(name)));
  };
  if (supplement) {
    addRoute('课堂原例','example');
    addRoute('原例与题型选练','class');
    addRoute('课件选择题','choices');
  } else {
    if (data.course === 'psych') actions.append(anchor('老师原例 · 4 段',extraPath+'?set=example'));
    if (tracks.has('focus')) {
      const toggle = button('练老师重点',() => openTrack(home === 'focus' ? 'plan' : 'focus'));
      toggle.id = 'lectures-switch';
      actions.append(toggle,anchor('七章讲解','./index.html#teacher'));
    }
    if (tracks.has('chapters')) {
      const switcher = button('选练章测',() => openTrack(home === 'chapters' ? 'plan' : 'chapters'));
      switcher.dataset.switch = '';
      actions.append(switcher);
    }
  }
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
  const paper = 'paper/' + requested.get('paper');
  const target = tracks.has(paper) ? paper : requested.get('set');
  const id = requested.get('paper') + ':' + requested.get('n');
  const at = requested.get('at');
  const match = tracks.get(paper)?.includes(id) ? id : target === 'focus' && focusSteps.has(at) ? at : null;
  openTrack(tracks.has(target) ? target : 'plan',match,false);
  if (requested.has('answers')) openAnswers(requested.get('answers'));
})();
