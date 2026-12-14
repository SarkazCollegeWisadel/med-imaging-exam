// Inlined only on the hub and the four December pages. No study data leaves this browser.
const DecemberDesk = (() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const {courses, tasks} = JSON.parse($('#december-plan').textContent);
  const prefix = 'study-desk:dec26:';
  const calendar = $('#calendar');
  const hub = document.body.dataset.deskPage === 'learn';
  const id = $('#deck-data') ? JSON.parse($('#deck-data').textContent).id : null;
  const memory = new Map();
  const storageNote = $('#storage');
  const group = $('#dec-agenda');
  const mobileNotes = new URLSearchParams(location.hash.slice(1));
  const room = {};
  let unavailable = false;
  let position = null;
  function read(key, fallback) {
    if (memory.has(key)) return memory.get(key) ?? fallback;
    try { return JSON.parse(localStorage.getItem(prefix+key)) ?? fallback; }
    catch { return fallback; }
  }
  function write(key, value) {
    try {
      if (value == null) localStorage.removeItem(prefix+key);
      else localStorage.setItem(prefix+key,JSON.stringify(value));
      memory.delete(key);
    } catch {
      unavailable = true;
      memory.set(key, value);
      if (storageNote) storageNote.textContent = '浏览器未允许保存。进度只在当前页面有效。';
    }
  }
  function done(t) { return !!t && read('task:'+t.id,false) === true; }
  function taskFor(k,part) { return tasks.find(t => t.k === k && t.part === part); }
  function setDone(task,value) {
    if (!task) return;
    write('task:'+task.id,value);
    refresh();
  }
  // Use UTC+8 also when a phone has a different local time zone.
  function clock(time=Date.now()) {
    const iso = new Date(time+8*3600000).toISOString();
    return {date:iso.slice(0,10), time:iso.slice(11,16)};
  }
  function code(t) { return typeof t.part === 'number' ? 'unit='+t.part : 'mode='+t.part; }
  function link(t) {
    const dest = new URL('../'+(t?courses[t.k].path+'?'+code(t):'learn/december.html'),location.href);
    dest.hash = new URLSearchParams(room).toString();
    return dest.href;
  }
  function active(k,now) {
    const c = courses[k];
    return now.date < c.date || (now.date === c.date && now.time < c.start);
  }
  // Late tasks stay accessible in the schedule. Don't stack them onto a new day's plan.
  function choose(scope=id,now=clock()) {
    const relevant = tasks.filter(t => !scope || t.k===scope);
    const exam = Object.entries(courses).find(([k,c]) => (!scope || scope===k) && now.date===c.date);
    if (exam) {
      const [k,c] = exam;
      if (now.time>=c.start) {
        return {title:c.name+(now.time<c.end?' · 考试中':' · 已考完'),detail:now.time<c.end?c.start+'–'+c.end:'今天的复习到这里，休息一下。'};
      }
      const task = taskFor(k,'quick');
      if (!done(task)) return {title:'考前 · '+c.start+' 开考',task};
      return {title:c.name+' · 考前复习完成',detail:'今天 '+c.start+'–'+c.end+' 考试'};
    }
    const today = relevant.filter(t=>t.date===now.date);
    const task = today.find(t=>!done(t));
    if (task) return {title:'今天 · '+(today.indexOf(task)+1)+' / '+today.length,task};
    const next = relevant.find(t=>t.date>now.date && !done(t));
    if (today.length) {
      const more=next?'下一次在 '+next.date.slice(5).replace('-',' 月 ')+' 日复习'+courses[next.k].name+'。':'可以收工了。';
      return {title:'今天已完成',detail:more};
    }
    if (next) return {title:next.date.slice(5).replace('-',' 月 ')+' 日'+(now.date<tasks[0].date?' · 预习':''),task:next};
    return {title:scope?courses[scope].name+' · 复习收尾':'三科复习收尾',
      detail:now.date>tasks.at(-1).date?'本轮日程已结束，仍可自由查阅。':'没有新的计划，已学内容可以随时回看。'};
  }
  function refresh() {
    const now=clock();
    if (calendar) {
      const boxes=all('[data-task]');
      for (const b of boxes) b.checked = read('task:'+b.dataset.task,false) === true;
      $('#progress').textContent = boxes.filter(b=>b.checked).length+' / '+boxes.length+' 项';
      for (const row of all('[data-date]')) {
        row.classList.toggle('today',row.dataset.date===now.date);
        row.classList.toggle('complete',[...row.querySelectorAll('[data-task]')].every(b=>b.checked));
      }
    }
    if (hub && (now.date<'2026-12-14' || now.date>tasks.at(-1).date)) {
      group.hidden=true;
      return;
    }
    const {title,detail,task} = choose(id,now);
    const c=task && courses[task.k];
    const continuing = position && active(id,now) && position.index>0 &&
      (!task || task.date!==now.date || task.part===position.part);
    const copy = continuing ? position.label+' · 第 '+(position.index+1)+' 张' :
        task ? (id?'':c.name+' · ')+task.text : detail;
    $('#dec-label').textContent=continuing?'接着上次':title+(task?'　'+task.minutes+' 分钟':'');
    $('#dec-title').textContent=copy;
    const action=$('#dec-go');
    const same = task && position && task.part===position.part;
    action.hidden=!continuing && !task && !!calendar;
    action.textContent=continuing?'继续自测 →':same?'练习 ↓':task?(task.date===now.date?'开始 →':'提前看 →'):'查看日程 →';
    action.href=continuing||same ? '#practice' : link(task);
    const more=$('#dec-more');
    more.hidden=!hub || !task;
    more.href=link(null);
    group.hidden=false;
  }
  if (!hub) {
    for (const key of ['room','seat']) {
      let value=mobileNotes.get(key);
      try {
        if (/^\d{1,8}$/.test(value)) sessionStorage.setItem(prefix+key,value);
        else value=sessionStorage.getItem(prefix+key);
      } catch {}
      if (/^\d{1,8}$/.test(value)) {
        room[key]=value;
        all('[data-private="'+key+'"]').forEach(el=>{
          el.textContent=' · '+(key==='room'?'考场 ':'座位 ')+value;
        });
      }
    }
    for (const el of all('a[data-peer]')) {
      if (!Object.keys(room).length) break;
      const u=new URL(el.href);
      u.hash=new URLSearchParams(room);
      el.href=u.href;
    }
    if (location.protocol==='file:' && storageNote) storageNote.textContent='本地文件可能无法跨页同步。日程可手动勾选。';
  }
  if (calendar) {
    for (const box of all('[data-task]')) {
      box.onchange=()=>setDone(tasks.find(t=>t.id===box.dataset.task),box.checked);
    }
    $('#print').onclick=()=>window.print();
  }
  addEventListener('pageshow',refresh);
  addEventListener('storage',event=>{if(!event.key || event.key.startsWith(prefix))refresh();});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  setInterval(()=>{if(!document.hidden)refresh();},60000);
  refresh();
  return {read,write,clock,taskFor,setDone,done,choose,refresh,link,courses,
          showCard(info){position=info;refresh();},
          saved:()=>!unavailable && location.protocol!=='file:'};
})();
