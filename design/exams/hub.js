  const board = byId('exam-board');
  const wide = window.matchMedia('(min-width: 1024px)');
  const main = byId('main-groups');
  const archive = byId('done-subjects-box');
  const archiveGrid = byId('done-subjects');
  const legacy = byId('archive-box');
  const extras = byId('done-extras');
  const project = byId('supplement-project');
  const shortcuts = byId('short-paths');
  const video = byId('video');
  const steps = all('#short-route [data-exam]');
  const plan = byId('dec-plan-link');
  const field = byId('search');
  const clear = byId('clear');
  const kindButtons = all('[data-kind-filter]');
  const routes = JSON.parse(byId('desk-resume-routes').textContent);
  const cards = all('#main-groups > details[data-exam], #done-subjects > details[data-exam]');
  const setOpen = (el,open,options) => {
    if (window.StudyDeskShell) window.StudyDeskShell.setDetailsOpen(el,open,options);
    else el.open = open;
  };
  for (const exam of exams) {
    exam.item = board.querySelector('[data-exam="'+exam.course+'"]');
    exam.card = cards.find(card => card.dataset.exam === exam.course);
    exam.step = steps.find(row => row.dataset.exam === exam.course);
    if (exam.step) {
      exam.step.querySelector('small').textContent = period(exam);
      const entry = document.createElement('li');
      entry.dataset.kind = 'quiz';
      entry.dataset.keywords = '補充練習';
      const a = document.createElement('a');
      a.href = '../supplement/index.html#'+exam.course;
      a.innerHTML = '<span class="res-left"><strong></strong></span><span class="arrow" aria-hidden="true">→</span>';
      a.querySelector('strong').textContent = '补充练习 · '+exam.item.dataset.shortTitle;
      entry.append(a);
      exam.extra = entry;
    }
  }
  const noncore = exams.filter(e => e.step);
  let activeKind = 'all', wasFiltering = false;
  let previousState;

  function countdown(e) {
    if (e.ended) return ['已结束','past'];
    if (e.running) return ['进行中','now'];
    if (!e.days) return ['今天 '+e.hour,'now'];
    if (e.days === 1) return ['明天','soon'];
    return ['剩 '+e.days+' 天',e.days<=3 ? 'soon' : 'later'];
  }
  function showExams(active, ended) {
    const focus = document.activeElement?.closest('.exam-item');
    place(byId('exam-upcoming'),active.map(e => e.item));
    place(byId('exam-ended'),ended.map(e => e.item));
    if (focus && byId('exam-ended').contains(focus)) byId('exam-done-fold').querySelector('summary').focus();
    for (const e of exams) {
      const [text,urgency] = countdown(e);
      const badge = e.item.querySelector('.exam-countdown');
      badge.textContent = text;
      badge.dataset.urgency = urgency;
      badge.dataset.status = e.ended ? 'done' : 'legacy';
      badge.hidden = false;
    }
    const next = active[0];
    board.querySelector('.exam-board-count').textContent = next ?
      active.length+(next.running ? ' 项未结束' : ' 项待考') : '全部结束';
    byId('exam-empty').hidden = Boolean(next);
    byId('exam-next').textContent = next ?
      (next.running ? '进行中' : '下一场')+' · '+next.date.slice(5)+' '+next.item.dataset.shortTitle+
      ' · '+(next.running ? next.until+' 结束' : countdown(next)[0]) : '全部结束 · 可查归档';
    const past = byId('exam-done-fold');
    past.querySelector('summary').textContent = '已结束 · '+ended.length+' 项';
    past.hidden = !ended.length;
    if (noncore.every(e => e.ended)) {
      if (plan.parentElement !== past) past.append(plan);
    }
    else if (plan.parentElement === past) past.before(plan);
  }

  function showSubjects(active,ended) {
    const remaining = noncore.filter(e => !e.ended);
    const pending = active.filter(e => e.card);
    const finished = ended.filter(e => e.card);
    const focus = document.activeElement;
    const moving = finished.find(e => main.contains(e.card) && e.card.contains(focus));
    for (const e of [...pending,...finished]) {
      const card = e.card;
      if (e.ended === card.classList.contains('subject-drawer')) setOpen(card,false,{animate:false});
      card.classList.toggle('is-priority', e === pending[0]);
      card.classList.toggle('subject-drawer',!e.ended);
      card.classList.toggle('archive-jar',e.ended);
      const when = card.querySelector('.subject-date');
      if (when) {
        when.textContent = e.date.slice(5);
        when.title = period(e)+' 北京时间';
        when.dataset.status = e === pending[0] ? 'exam' : 'legacy';
        when.hidden = e.ended;
      }
      if (e.extra) {
        if (e.ended && !e.extra.parentElement) card.querySelector('ul').append(e.extra);
        if (!e.ended) e.extra.remove();
        card.querySelector('.subj-hint').textContent = card.querySelectorAll('li').length+' 项';
        e.step.hidden = Boolean(remaining.length) && e.ended;
      }
    }
    const nodes = pending.map(e => e.card);
    if (remaining.length) {
      nodes.push(project);
      if (shortcuts.parentElement === extras) byId('searchbar').before(shortcuts);
    } else {
      if (shortcuts.parentElement !== extras) setOpen(shortcuts,false,{animate:false});
      place(extras,[shortcuts,project]);
    }
    place(main,nodes);
    place(archiveGrid,finished.map(e => e.card));
    shortcuts.querySelector('summary').textContent = remaining.length===3 ? '三科最短复习路线' :
      remaining.length ? '最短复习路线' : '三科最短复习路线 · 已归档';
    byId('done-subjects-title').textContent = '已考归档 · '+finished.length+' 项';
    if (moving) archive.querySelector('summary').focus({preventScroll:true});
  }

  // A remembered URL can only refine a registered page. Never promote a finished course.
  function lastVisit() {
    const last = window.StudyDeskShell?.getLastVisit?.();
    if (!last?.title || !Object.hasOwn(routes,last.pageId)) return null;
    const path = routes[last.pageId], route = '../'+path;
    const destination = new URL(route,location.href);
    try {
      const saved = new URL(last.href,location.href);
      const normal = value => value.replace(/\/index\.html$/, '/');
      if (saved.origin===destination.origin && saved.protocol===destination.protocol &&
          normal(saved.pathname)===normal(destination.pathname)) {
        destination.search = saved.search;
        destination.hash = saved.hash;
      }
    } catch {}
    let course = path.split('/')[0];
    if (path === 'oral-finals/labs.html' || course === 'odontogenic') course = 'patho';
    if (course === 'supplement') course = path === 'supplement/index.html' ?
      destination.hash.slice(1) : path.split('/')[1].slice(0,-5);
    const group = path === 'learn/december.html' || path === 'supplement/index.html';
    const e = eventFor(course);
    const ended = e ? e.ended : group ? noncore.every(exam => exam.ended) : true;
    return {ended,href:route+destination.search+destination.hash,
      label:last.subject ? last.subject+' · '+last.title : last.title, quiz:last.kind==='quiz'};
  }

  function recommend(active) {
    const last = lastVisit();
    const archived = byId('archived-resume');
    archived.hidden = !last?.ended;
    if (last?.ended) {
      archived.href = last.href;
      archived.textContent = '继续上次 · '+last.label+' →';
    }
    const label = byId('resume-text');
    const link = byId('resume-link');
    const tag = document.createElement('span');
    const next = active.find(e => e.card);
    const resume = last && !last.ended;
    // Lead with a live question. Keep a real previous visit available below it.
    const priority = next?.course === 'premed' && !byId('v-body').hidden;
    video.hidden = !priority || wasFiltering;
    byId('resume-card').hidden = priority && !resume;
    tag.textContent = resume ? '继续上次' : next ? next.step ? '刷题' : '复习' : '归档';
    const title = priority ? '预防医学 · 老师视频题' :
      next && (next.item.dataset.shortTitle+(next.step ? ' · 先练 10 题' : ' · '+shortDate(next)));
    label.replaceChildren(tag,document.createTextNode(resume ? last.label : title || '本轮考试已结束'));
    link.href = resume ? last.href : next ? next.item.querySelector('.exam-title').getAttribute('href') : '#done-subjects-box';
    link.textContent = resume ? last.quiz ? '继续刷题 →' : '继续 →' : next ?
      next.step ? '开始刷题 →' : '开始复习 →' : '查看归档 →';
  }

  function filter() {
    const terms = field.value.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    const filtering = activeKind !== 'all' || terms.length > 0;
    const matches = (text,kind) => (activeKind==='all' || kind===activeKind) &&
      terms.every(t => text.toLocaleLowerCase().includes(t));
    function matching(container) {
      let count = 0;
      for (const panel of container.querySelectorAll('.subject-drawer, .archive-jar')) {
        const context = panel.querySelector('h2, summary > span:first-child').textContent+' '+(panel.dataset.keywords || '');
        let hits = 0;
        for (const row of panel.querySelectorAll('li')) {
          row.hidden = !matches([context,row.textContent,row.dataset.keywords || ''].join(' '),row.dataset.kind);
          if (!row.hidden) hits++;
        }
        panel.hidden = !hits;
        if (filtering || wasFiltering) setOpen(panel,!!hits && (container===main ? filtering : !!terms.length));
        count += hits;
      }
      return count;
    }
    let live = matching(main);
    let past = matching(archiveGrid);
    const old = matching(legacy);
    const current = noncore.filter(e => !e.ended);
    const keywords = (current.length ? current : noncore).map(e => e.item.dataset.shortTitle).join(' ');
    project.hidden = !matches(project.textContent+' '+project.dataset.keywords+' '+keywords,project.dataset.kind);
    if (!project.hidden) {
      if (current.length) live++;
      else past++;
    }
    main.hidden = !live;
    shortcuts.hidden = filtering;
    archive.hidden = !past;
    legacy.hidden = !old;
    if (filtering || wasFiltering) {
      setOpen(archive,terms.length>0 && past>0);
      setOpen(legacy,terms.length>0 && old>0 && !live && !past);
    }
    wasFiltering = filtering;
    recommend(exams.filter(e => !e.ended));
    clear.hidden = !terms.length;
    byId('empty').hidden = Boolean(live+past+old);
  }

  for (const btn of kindButtons) btn.addEventListener('click',() => {
    activeKind = btn.dataset.kindFilter;
    for (const other of kindButtons) other.setAttribute('aria-pressed',String(other===btn));
    filter();
  });
  field.addEventListener('input',filter);
  clear.addEventListener('click',() => { field.value = ''; filter(); field.focus(); });
  byId('searchbar').hidden = false;
  const syncBoard = () => setOpen(board,wide.matches,{animate:false});
  wide.addEventListener('change',syncBoard);
  syncBoard();
  watch(() => {
    const active = exams.filter(e => !e.ended);
    const ended = exams.filter(e => e.ended).reverse();
    const key = exams.map(e => [e.ended,e.running,e.days].join('/')).join(',');
    if (key!==previousState) {
      previousState = key;
      showExams(active,ended);
      showSubjects(active,ended);
      filter();
    } else recommend(active);
  });
  function revealArchive() {
    if (location.hash === '#exam-board') setOpen(board,true,{animate:false});
    const short = location.hash === '#short-route';
    if ((short && extras.contains(shortcuts)) || location.hash === '#done-subjects-box') {
      setOpen(archive,true,{animate:false});
    }
    if (short) setOpen(shortcuts,true,{animate:false});
  }
  window.addEventListener('hashchange',revealArchive);
  byId('resume-link').addEventListener('click',e => {
    if (e.currentTarget.hash==='#done-subjects-box') setOpen(archive,true,{animate:false});
  });
  window.addEventListener('pageshow',filter);
  revealArchive();
