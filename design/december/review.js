(() => {
  'use strict';
  const desk=DecemberDesk;
  const $ = selector=>document.querySelector(selector);
  const all = selector=>[...document.querySelectorAll(selector)];
  const deck=JSON.parse($('#deck-data').textContent);
  const prompts=JSON.parse($('#short-prompts').textContent);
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
    $('#known').textContent='有把握 '+n+' / '+cards.length;
    $('#review-label').textContent='回看'+(weak().length?' '+weak().length:'');
    for(const [i,sec] of sections.entries()){
      const part=cards.filter(c=>c.unit===i+1);
      const flag=part.some(c=>marks[c.id]==='again');
      const s=sec.querySelector('.unit-state');
      s.textContent=flag?'可回看':part.every(c=>marks[c.id]==='yes')?'✓':'';
    }
  }
  function end(){
    const {ids}=round;
    const missing=pending();
    const heading=$('#end-heading'),detail=$('#end-note'),action=$('#again-btn');
    $('#reset-round').hidden=!ids.length;
    action.hidden=false;
    detail.textContent='';
    if(!ids.length){
      heading.textContent='还没有留着回看的卡';
      detail.textContent='看到想再想想的题，可以点“留着再看”。';
      action.textContent='回到这一节';
      action.onclick=()=>activate('unit');
    }else if(missing.length){
      heading.textContent='先看到这里。';
      detail.textContent='略过的卡留在原处，下次可以接着看。';
      action.textContent='看刚才略过的卡';
      action.onclick=()=>{round.index=ids.indexOf(missing[0]);round.catchUp=true;persist();paint();focusCard();};
    }else{
      heading.textContent=round.mode==='unit'?'这一节看完了。':'这一组看完了。';
      const kept=ids.some(n=>marks[n]==='again');
      if(kept)detail.textContent='留着再看的卡，放在“换一组”里的“回看”了。';
      if(round.mode==='unit' && validUnit(currentUnit+1)){
        action.textContent='看看下一节 →';
        action.onclick=()=>activate('unit',currentUnit+1);
      }else if(kept && round.mode!=='quick'){
        action.textContent='回看刚才的卡';
        action.onclick=()=>activate('review',currentUnit,true);
      }else action.hidden=true;
    }
  }
  function paint(){
    stats();
    const {ids,index,mode}=round;
    const c=card(ids[index]);
    revealed=false;
    $('#draft').value='';
    $('#note-panel').open=false;
    $('#compare').open=false;
    $('#back').hidden=$('#rate').hidden=true;
    $('#reveal').setAttribute('aria-expanded','false');
    $('#reveal-area').hidden=$('#question').hidden=!c;
    $('#round').hidden=!!c;
    $('#prev').disabled=index===0;
    $('#next').disabled=!c;
    $('#next').textContent=index===ids.length-1?'先到这里':'换一张 →';
    $('#undo').hidden=!undo;
    $('#selection').hidden=!['quick','planned','review'].includes(mode);
    $('#selection').textContent=mode==='review'?'回看自己留下的卡。':'先看留过标记和到期的卡，再补重点。';
    $('#pos').textContent=c?(index+1)+' / '+ids.length:'';
    $('#sect').textContent=c?c.name:label();
    if(!c){end();return;}
    // A single cue comes first. Original cards and source pointers stay intact.
    const short=prompts[c.id-1];
    const [question,answer,why]=short || [c.q,c.a,c.why];
    $('#stem').textContent=question;
    $('#answer').textContent=answer;
    $('#why').textContent=why;
    $('#compare-label').textContent=short?'完整自测与出处':'查看出处';
    $('#full-card').hidden=!short;
    $('#full-q').textContent=c.q;
    $('#full-a').textContent=c.a;
    $('#full-why').textContent=c.why;
    $('#cite').textContent=c.src;
    $('#yes').textContent=pending().some(n=>n!==c.id)?'明白了，下一张 →':'明白了';
    $('#jumps').replaceChildren(...deck.routes[c.id-1].map(([title,url])=>{
      const a=document.createElement('a');
      a.textContent=title+' ↗';a.href=url;
      a.target='_blank';a.rel='noopener noreferrer';
      return a;
    }));
  }
  function drawer(open){
    $('#filter-drawer').hidden=!open;
    $('#filter-toggle').setAttribute('aria-expanded',String(open));
  }
  $('#filter-toggle').onclick=()=>drawer($('#filter-drawer').hidden);
  function begin(mode,unit=currentUnit,fresh=false){
    drawer(false);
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
    modes.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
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
    if($('#practice').getBoundingClientRect().top<60)focusCard();
  }
  function reveal(){
    if(!round.ids[round.index])return;
    revealed=true;
    $('#reveal').setAttribute('aria-expanded','true');
    $('#back').hidden=false;
    $('#rate').hidden=false;
    $('#reveal-area').hidden=true;
    if($('#rate').getBoundingClientRect().bottom>innerHeight)$('#back').scrollIntoView({block:'start'});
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
  const reset=()=>begin(round.mode,round.unit,true);
  $('#reset-round').onclick=reset;
  $('#restart').onclick=reset;
  modes.forEach(b=>b.onclick=()=>{
    if(b.getAttribute('aria-pressed')==='true' && round.ids[round.index])drawer(false);
    else activate(b.dataset.mode);
  });
  all('[data-practice]').forEach(b=>b.onclick=()=>{
    activate('unit',Number(b.dataset.practice));
    $('#outline').open=false;
    focusCard();
  });
  function followLink(){
    const hash=location.hash;
    if(hash==='#outline'||/^#topic-\d+$/.test(hash)||hash==='#sources'){
      const target=document.getElementById(hash.slice(1));
      if(!target)return;
      if(hash!=='#sources')$('#outline').open=true;
      target.open=true;
      requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
    }
  }
  all('a[href="#outline"]').forEach(a=>a.onclick=e=>{
    e.preventDefault();
    $('#outline').open=true;
    $('#outline').scrollIntoView({block:'start'});
  });
  addEventListener('hashchange',followLink);
  const params=new URLSearchParams(location.search);
  const sel=Number(params.get('unit'));
  const m=params.get('mode');
  const resume=desk.read(lastKey,null);
  const today=desk.today()?.part;
  refreshRatings();
  // No launcher and no full-deck commitment. A direct link always wins.
  let initial=validUnit(sel)?sel:1;
  let selected=m==='quick'?'quick':m==='review'?'planned':m==='weak'?'review':m==='all'?'all':'unit';
  if(!m && !validUnit(sel)){
    if(today==='quick'){
      selected='quick';
    }else if(resume && ['all','unit','quick','planned','review'].includes(resume.mode)
      && validUnit(resume.unit) && valid(desk.read(saveKey(resume.mode,resume.unit),null),resume.mode,resume.unit)){
      initial=resume.unit;
      selected=resume.mode;
    }else if(today==='review'){
      selected='planned';
    }else{
      const untouched=cards.find(c=>!marks[c.id]);
      initial=validUnit(today)?today:untouched?.unit || weak()[0]?.unit || 1;
    }
  }
  currentUnit=initial;
  begin(selected,initial);
  followLink();
  function sync(){
    refreshRatings();
    stats();
  }
  addEventListener('pageshow',sync);
  addEventListener('storage',sync);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync();});
  addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!$('#filter-drawer').hidden){drawer(false);$('#filter-toggle').focus();return;}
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
