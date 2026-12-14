// A course receives only its own dates and tasks. The full schedule lives in learn/.
const DecemberDesk = (() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const all = selector => [...document.querySelectorAll(selector)];
  const {courses,tasks} = JSON.parse($('#december-plan').textContent);
  const prefix = 'study-desk:dec26:';
  const calendar = $('#calendar');
  const memory = new Map();
  const room = {};
  const fragment = new URLSearchParams(location.hash.slice(1));
  function read(key,fallback){
    if(memory.has(key))return memory.get(key) ?? fallback;
    try{return JSON.parse(localStorage.getItem(prefix+key)) ?? fallback;}
    catch{return fallback;}
  }
  function write(key,value){
    try{
      if(value==null)localStorage.removeItem(prefix+key);
      else localStorage.setItem(prefix+key,JSON.stringify(value));
      memory.delete(key);
    }catch{
      memory.set(key,value);
      const note=$('#storage-alert') || $('#storage');
      note.textContent='浏览器未允许保存。进度只在当前页面有效。';
      note.hidden=false;
    }
  }
  function done(t){return !!t && read('task:'+t.id,false)===true;}
  function taskFor(k,part){return tasks.find(t=>t.k===k && t.part===part);}
  function setDone(task,value){
    if(!task)return;
    write('task:'+task.id,value);
    if(calendar)refresh();
  }
  function clock(time=Date.now()){
    const iso=new Date(time+8*3600000).toISOString();
    return {date:iso.slice(0,10),time:iso.slice(11,16)};
  }
  function today(now=clock()){
    return tasks.find(t=>t.date===now.date && !done(t) &&
      (t.part!=='quick'||now.time<courses[t.k].start));
  }
  function link(t){
    const code=(typeof t.part==='number'?'unit=':'mode=')+t.part;
    const u=new URL('../'+courses[t.k].path+'?'+code,location.href);
    const key=t.k==='p'?'room':t.k==='y'?'seat':null;
    if(key && room[key])u.hash=key+'='+room[key];
    return u.href;
  }
  for(const key of ['room','seat']){
    const slots=all('[data-private="'+key+'"]');
    if(!slots.length)continue;
    let value=fragment.get(key);
    try{
      if(/^\d{1,8}$/.test(value))sessionStorage.setItem(prefix+key,value);
      else value=sessionStorage.getItem(prefix+key);
    }catch{}
    if(/^\d{1,8}$/.test(value)){
      room[key]=value;
      slots.forEach(el=>el.textContent=' · '+(key==='room'?'考场 ':'座位 ')+value);
    }
  }
  if(location.protocol==='file:')$('#storage').textContent='本地打开时，进度可能无法跨页同步。可手动勾选日程。';

  function refresh(){
    const now=clock();
    const boxes=all('[data-task]');
    for(const b of boxes)b.checked=read('task:'+b.dataset.task,false)===true;
    $('#progress').textContent=boxes.filter(b=>b.checked).length+' / '+boxes.length+' 项';
    for(const row of all('[data-date]')){
      row.classList.toggle('today',row.dataset.date===now.date);
      row.classList.toggle('complete',[...row.querySelectorAll('[data-task]')].every(b=>b.checked));
    }
    const exam=Object.values(courses).find(c=>c.date===now.date);
    const preview=now.date<tasks[0].date;
    const t=preview?tasks.find(t=>!done(t)):today(now);
    const go=$('#dec-go'), label=$('#dec-label'), title=$('#dec-title');
    go.hidden=!t;
    if(t){
      const c=courses[t.k];
      const when=preview?'12 月 '+t.date.slice(8)+' 日':'今天';
      label.textContent=when+' · '+c.name+(exam?'　'+exam.start+' 开考':'');
      title.textContent=t.text;
      go.href=link(t);
      go.textContent='打开'+c.name+' →';
    }else if(exam){
      label.textContent=exam.name+'　'+exam.start+'–'+exam.end;
      title.textContent=now.time<exam.start?'考前复习已完成':now.time<exam.end?'考试中':'考试已结束';
    }else{
      label.textContent='复习日程';
      title.textContent=now.date>tasks.at(-1).date?'本轮复习已结束':'今天先到这里。';
    }
  }
  if(calendar){
    for(const box of all('[data-task]')){
      const task=tasks.find(t=>t.id===box.dataset.task);
      box.onchange=()=>setDone(task,box.checked);
      box.nextElementSibling.href=link(task);
    }
    $('#print').onclick=()=>window.print();
    let wasOpen;
    addEventListener('beforeprint',()=>{wasOpen=$('#all-days').open;$('#all-days').open=true;});
    addEventListener('afterprint',()=>{$('#all-days').open=wasOpen;});
    addEventListener('pageshow',refresh);
    addEventListener('storage',e=>{if(!e.key || e.key.startsWith(prefix))refresh();});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
    setInterval(()=>{if(!document.hidden)refresh();},60000);
    refresh();
  }
  return {read,write,clock,taskFor,setDone,done,today,courses};
})();
