(() => {
  'use strict';
  const desk=DecemberDesk;
  const $ = selector=>document.querySelector(selector);
  const all = selector=>[...document.querySelectorAll(selector)];
  const deck=JSON.parse($('#deck-data').textContent);
  const id=deck.id;
  const exam=desk.courses[id];
  const day=86400000;
  const cards=deck.units.flatMap((u,i)=>u.cards.map((c,j)=>({
    id:i*2+j+1,unit:i+1,name:u.name,tag:c[0],q:c[1],a:c[2],why:c[3],src:c[4]
  })));
  const card=n=>cards[n-1];
  const num=n=>String(n).padStart(2,'0');
  const marksKey='cards:'+id;
  const historyKey='history:'+id;
  const lastKey='last:'+id;
  const stamp=(mode,unit)=>mode==='unit'?'unit'+unit:mode;
  const saveKey=(mode,unit)=>'round:'+id+':'+stamp(mode,unit);
  const validUnit=u=>Number.isInteger(u) && u>0 && u<=deck.units.length;
  const modes=all('[data-mode]');
  const sections=all('.topic');
  let marks={}, history={}, round, currentUnit=1, revealed=false, undo;
  function refreshRatings(){
    marks=desk.read(marksKey,{});
    history=desk.read(historyKey,{});
  }
  const weak=()=>cards.filter(c=>marks[c.id]==='again');
  const due=(n,date)=>marks[n]==='yes' && history[n]?.due && history[n].due<=date;
  // Sort by explicit weak marks, due reviews, then untouched key points.
  // Within a group favour repeated errors, then the oldest review.
  function ranked(date) {
    const rank=c=>marks[c.id]==='again'?0:due(c.id,date)?1:
      !marks[c.id]?(deck.quick.includes(c.id)?2:3):deck.quick.includes(c.id)?4:5;
    return cards.slice().sort((a,b)=>{
      const x=history[a.id], y=history[b.id];
      return rank(a)-rank(b) ||
        ((y?.miss||0)-(x?.miss||0)) ||
        ((x?.at||0)-(y?.at||0)) ||
        deck.quick.indexOf(a.id)-deck.quick.indexOf(b.id) || a.id-b.id;
    });
  }
  function record(n,value) {
    const now=Date.now(), date=desk.clock(now).date, prior=history[n]||{};
    const hits=value==='again'?0:Math.min(3,(prior.hits||0)+Number(prior.date!==date || !prior.hits));
    const target=desk.clock(now+[0,1,3,6][hits]*day).date;
    const next=hits && date<exam.date ? (target>exam.date?exam.date:target) : null;
    marks[n]=value;
    history[n]={at:now,date,hits,miss:(prior.miss||0)+Number(!hits),due:next};
    desk.write(historyKey,history);
    desk.write(marksKey,marks);
  }
  function task(){
    const part={unit:round.unit,planned:'review',quick:'quick'}[round.mode];
    return part && desk.taskFor(id,part);
  }
  function label(){
    return {all:'全套',review:'待回练',quick:'考前四张',planned:'回练查漏',unit:'第 '+num(round.unit)+' 节'}[round.mode];
  }
  function pending(){
    return round.ids.filter(n=>!round.rated[n]);
  }
  function valid(saved,mode,unit){
    if (!saved || saved.mode!==mode || saved.unit!==unit || !Array.isArray(saved.ids)
         || !Number.isInteger(saved.index) || saved.index<0 || saved.index>=saved.ids.length
         || !saved.rated || typeof saved.rated!=='object') return false;
    if (mode==='quick'||mode==='planned'||mode==='review') {
      if(saved.date!==desk.clock().date)return false;
    }
    if(mode==='review' && saved.ids.some(n=>!saved.rated[n] && marks[n]!=='again'))return false;
    return saved.ids.every(n=>Number.isInteger(n) && card(n) && (mode!=='unit'||unit===card(n).unit));
  }
  function persist() {
    const {mode,unit,index,ids}=round;
    const key=saveKey(mode,unit);
    if(index>=ids.length && !pending().length) {
      desk.write(key,null);
      if(desk.read(lastKey,{})?.stamp===stamp(mode,unit))desk.write(lastKey,null);
    } else if(ids.length) {
      const copy={...round,index:index<ids.length?index:ids.indexOf(pending()[0])};
      desk.write(key,copy);
      desk.write(lastKey,{mode,unit,stamp:stamp(mode,unit)});
    }
  }
  function clearLabel(){
    $('#resume-msg').hidden=true;
  }
  function stats(){
    const n=cards.filter(c=>marks[c.id]==='yes').length;
    $('#known').textContent='已掌握 '+n+' / '+cards.length;
    $('#review-label').textContent=round.mode==='planned'?'查漏 '+round.ids.length+' 张':'待回练 '+weak().length;
    $('#meter').replaceChildren(...cards.map(c=>{
      const el=document.createElement('i');
      el.className=marks[c.id]||'';
      return el;
    }));
    for (const [i,sec] of sections.entries()) {
      const part=cards.filter(c=>c.unit===i+1);
      const ok=part.filter(c=>marks[c.id]==='yes').length;
      const flag=part.some(c=>marks[c.id]==='again');
      const s=sec.querySelector('.unit-state');
      s.textContent=flag?'待回练':ok===2?'已掌握':ok?'1 / 2':'';
      s.dataset.mark=flag?'again':ok===2?'yes':'';
    }
    if (round && card(round.ids[round.index])) {
      const n=round.ids[round.index];
      $('#flag').textContent=marks[n]==='again'?'待回练':due(n,desk.clock().date)?'到期复习':marks[n]==='yes'?'已掌握':'未自评';
    }
  }
  function end() {
    const {ids,rated}=round;
    const missing=pending(), count=weak().length;
    const studied=ids.filter(n=>rated[n]).length;
    const passed=ids.filter(n=>rated[n]==='yes').length;
    const label=$('#end-heading'), detail=$('#end-note'), action=$('#again-btn');
    const next=$('#after-task');
    next.hidden=true;
    $('#reset-round').hidden=!ids.length;
    action.hidden=false;
    if (!ids.length) {
      label.textContent='暂时没有待回练卡';
      detail.textContent='标记“还不稳”的卡会出现在这里。';
      action.textContent='抽四张查漏';
      action.onclick=()=>activate('quick',currentUnit,true);
      return;
    }
    if(missing.length){
      label.textContent='还有 '+missing.length+' 张没自评';
      detail.textContent='本轮已自评 '+studied+' / '+ids.length+' 张。跳过的卡不计完成。';
      action.textContent='补答 '+missing.length+' 张';
      action.onclick=()=>{round.index=ids.indexOf(missing[0]);round.catchUp=true;persist();paint();focusCard();};
      return;
    }
    label.textContent='本轮完成 · '+studied+' 张';
    const synced=task() && desk.done(task()) && desk.saved();
    detail.textContent='已掌握 '+passed+' 张，待巩固 '+(studied-passed)+' 张。'+(synced?'已勾选对应日程。':'');
    if(count){
      action.textContent='回练 '+count+' 张';
      action.onclick=()=>activate('review',currentUnit,true);
    }else{
      action.textContent='返回日程';
      action.onclick=()=>location.href=desk.link(null);
    }
    if(synced){
      const recommendation=desk.choose(null);
      if(recommendation.task?.date===desk.clock().date){
        next.textContent='下一项 · '+desk.courses[recommendation.task.k].name+'　'+recommendation.task.text+' →';
        next.href=desk.link(recommendation.task);
        next.hidden=false;
      }
    }
  }
  function paint(){
    stats();
    const {ids,index,mode}=round;
    const c=card(ids[index]);
    desk.showCard(c?{part:task()?.part,label:label(),index}:null);
    revealed=false;
    $('#draft').value='';
    $('#note-panel').open=false;
    $('#back').hidden=true;
    $('#rate').hidden=true;
    $('#reveal-area').hidden=!c;
    $('#question').hidden=!c;
    $('#round').hidden=!!c;
    $('#prev').disabled=index===0;
    $('#next').disabled=!c;
    $('#next').textContent=index===ids.length-1?'本轮小结 →':'下一张 →';
    $('#undo').hidden=!undo;
    $('#undo').textContent=undo?'撤销上次自评':'';
    const selection=$('#selection');
    selection.hidden=!c || !['quick','planned','review'].includes(mode);
    if(!selection.hidden)selection.textContent=mode==='review'?'只练标记过“还不稳”的卡。':
      (mode==='quick'?'选 4 张':'最多 6 张')+' · 先练不稳和到期的卡，再补重点。';
    if(!c){$('#flag').textContent='';end();return;}
    $('#pos').textContent=num(index+1)+' / '+num(ids.length);
    $('#sect').textContent=num(c.unit)+'  '+c.name;
    $('#stem').textContent=c.q;
    $('#answer').textContent=c.a;
    $('#why').textContent=c.why;
    $('#cite').textContent=c.src;
    $('#jumps').replaceChildren(...deck.routes[c.id-1].map(([title,url])=>{
      const a=document.createElement('a');
      a.textContent=title+' ↗';a.href=url;
      a.target='_blank';a.rel='noopener noreferrer';
      return a;
    }));
    $('#hint').textContent=c.tag==='桶'?'先说准关键词，再核对。':'先给结论，再说一条判断依据。';
  }
  function begin(mode,unit=currentUnit,fresh=false){
    refreshRatings();
    clearLabel();
    undo=null;
    const date=desk.clock().date;
    const selected=mode==='unit'?unit:1;
    const key=saveKey(mode,selected);
    const saved=desk.read(key,null);
    if(!fresh && valid(saved,mode,selected)) {
      round=saved;
      $('#resume-msg').hidden=false;
    } else {
      const sequence=mode==='quick'?ranked(date).slice(0,4):
        mode==='planned'?ranked(date).slice(0,Math.min(6,Math.max(4,weak().length))):
        mode==='review'?ranked(date).filter(c=>marks[c.id]==='again'):
        mode==='unit'?cards.filter(c=>c.unit===selected):cards;
      round={mode,unit:selected,date,ids:sequence.map(c=>c.id),index:0,rated:{}};
      if(fresh) {
        desk.write(key,null);
        if(desk.read(lastKey,{})?.stamp===stamp(mode,selected))desk.write(lastKey,null);
      }
    }
    if(mode==='unit')currentUnit=unit;
    modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===(mode==='planned'?'review':mode))));
    $('#unitmode').textContent='第 '+num(currentUnit)+' 节';
    paint();
  }
  // Update the deep link when a learner changes sections inside a dated task.
  // Keep room/seat fragments intact. Some file:// browsers restrict replaceState.
  function activate(mode,unit=currentUnit,fresh=false){
    const url=new URL(location.href);
    const code={planned:'review',review:'weak'}[mode]||mode;
    url.search=mode==='unit'?'unit='+unit:'mode='+code;
    try{
      window.history.replaceState(window.history.state,'',url);
      const visit=window.StudyDeskShell?.getLastVisit?.();
      if(visit?.pageId===document.body.dataset.deskPage){
        localStorage.setItem('study-desk:last-visit:v3',JSON.stringify({...visit,href:url.href}));
      }
    }catch{}
    begin(mode,unit,fresh);
  }
  function focusCard(){
    $('#practice').scrollIntoView({block:'start'});
    $('#practice').focus({preventScroll:true});
  }
  function move(step) {
    clearLabel();
    const max=round.ids.length;
    round.index=Math.max(0,Math.min(max,round.index+step));
    persist();
    paint();
    if($('#practice').getBoundingClientRect().top<0)focusCard();
  }
  function reveal(){
    if(!round.ids[round.index])return;
    revealed=true;
    $('#back').hidden=false;
    $('#rate').hidden=false;
    $('#reveal-area').hidden=true;
    if($('#rate').getBoundingClientRect().bottom>innerHeight)$('#rate').scrollIntoView({block:'nearest'});
  }
  function grade(value){
    const n=round.ids[round.index];
    if(!revealed || !n)return;
    refreshRatings();
    const t=task();
    undo={n,index:round.index,old:marks[n],prior:history[n],rated:round.rated[n],changed:false};
    record(n,value);
    undo.at=history[n].at;
    round.rated[n]=value;
    if(!pending().length){
      if(t && !desk.done(t) && (round.mode!=='quick'||t.date===desk.clock().date)){
        desk.setDone(t,true);
        undo.changed=true;
      }
      round.index=round.ids.length-1;
    }else if(round.catchUp){
      round.index=round.ids.indexOf(pending()[0])-1;
    }
    move(1);
  }
  function undoGrade(){
    if(!undo)return;
    refreshRatings();
    const {n,index,old,prior,rated,changed,at}=undo;
    undo=null;
    if(history[n]?.at!==at){paint();return;}
    if(old)marks[n]=old;else delete marks[n];
    if(prior)history[n]=prior;else delete history[n];
    if(rated)round.rated[n]=rated;else delete round.rated[n];
    if(changed)desk.setDone(task(),false);
    desk.write(marksKey,marks);
    desk.write(historyKey,history);
    round.index=index;
    persist();
    paint();
    reveal();
  }
  $('#undo').onclick=undoGrade;
  $('#reveal').onclick=reveal;
  $('#yes').onclick=()=>grade('yes');
  $('#retry').onclick=()=>grade('again');
  $('#prev').onclick=()=>move(-1);
  $('#next').onclick=()=>move(1);
  const reset=()=>{begin(round.mode,round.unit,true);desk.refresh();};
  $('#reset-round').onclick=reset;
  $('#restart').onclick=reset;
  modes.forEach(b=>b.onclick=()=>{
    const mode=b.dataset.mode;
    if(b.getAttribute('aria-pressed')==='true' && round.ids[round.index])return;
    activate(mode);
  });
  all('[data-practice]').forEach(b=>b.onclick=()=>{activate('unit',Number(b.dataset.practice));focusCard();});
  all('.src-link,[href="#sources"]').forEach(a=>a.addEventListener('click',()=>{$('#sources').open=true;}));
  const params=new URLSearchParams(location.search);
  const sel=Number(params.get('unit'));
  const m=params.get('mode');
  const resume=desk.read(lastKey,null);
  let initial=validUnit(sel)?sel:1;
  let selected=m==='quick'?'quick':m==='review'?'planned':m==='weak'?'review':validUnit(sel)?'unit':'all';
  refreshRatings();
  if(!m && !sel && resume && ['all','unit','quick','planned','review'].includes(resume.mode)
     && validUnit(resume.unit) && valid(desk.read(saveKey(resume.mode,resume.unit),null),resume.mode,resume.unit)){
    initial=resume.unit;
    selected=resume.mode;
  }
  currentUnit=initial;
  const current=$('#topic-'+initial);
  sections.forEach(t=>t.open=t===current);
  begin(selected,initial);
  if(m)requestAnimationFrame(focusCard);
  else if (validUnit(sel) && initial>1)requestAnimationFrame(()=>current.scrollIntoView({block:'start'}));
  sections.forEach((node,i)=>node.addEventListener('toggle',()=>{
    if(!node.open || currentUnit===i+1)return;
    currentUnit=i+1;
    if(round.mode==='unit')activate('unit',currentUnit);
    else $('#unitmode').textContent='第 '+num(currentUnit)+' 节';
  }));
  function sync(){
    refreshRatings();
    stats();
  }
  addEventListener('pageshow',sync);
  addEventListener('storage',sync);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest('summary,a,input,select,textarea,[contenteditable]')||!$('#page-popover').hidden)return;
    if(e.key==='ArrowRight'&&!$('#next').disabled)move(1);
    else if(e.key==='ArrowLeft'&&!$('#prev').disabled)move(-1);
    else if(e.key===' '&&!e.target.closest('button')&&!revealed&&round.ids[round.index])reveal();
    else if(e.key==='1'&&revealed)grade('again');
    else if(e.key==='2'&&revealed)grade('yes');
    else return;
    e.preventDefault();
  });
})();
