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
  const tabs=all('#subject-tabs [role="tab"]');
  const practice=$('#practice'), outline=$('#outline');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const effects=new Map();
  // Paint the new state first. A cancelled animation never owns any UI state.
  function enter(node,x=0,y=0){
    effects.get(node)?.cancel();
    effects.delete(node);
    if(reduce.matches || !node.animate || !node.getClientRects().length)return;
    const animation=node.animate([
      {opacity:.77,transform:'translate('+x+'px,'+y+'px)'},
      {opacity:1,transform:'none'}
    ],{duration:185,easing:'cubic-bezier(.2,.78,.25,1)'});
    effects.set(node,animation);
    animation.onfinish=animation.oncancel=()=>{
      if(effects.get(node)===animation)effects.delete(node);
    };
  }
  function stopMotion(){
    for(const animation of effects.values())animation.cancel();
    effects.clear();
  }
  reduce.addEventListener?.('change',stopMotion);
  addEventListener('pagehide',stopMotion);
  // Stop a pending shared disclosure animation before resetting a card. Otherwise
  // its finish callback can reopen a textarea or explanation on the next card.
  function settle(node,open){
    if(!node.matches('details'))return;
    if(window.StudyDeskShell?.setDetailsOpen)window.StudyDeskShell.setDetailsOpen(node,open,{animate:false});
    else node.open=open;
  }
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
    settle($('#note-panel'),false);
    settle($('#compare'),false);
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
    currentUnit=c.unit;
    $('#unitmode').textContent='第 '+num(currentUnit)+' 节';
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
    if(open)enter($('#filter-drawer'),0,-4);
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
    // A bare course URL can open today's lesson or resume a previous group.
    // Keep only its identity in history, never answers, notes or personal details.
    const h=window.history;
    const route=h.state?.deskRound;
    if(route?.mode!==mode || route.unit!==selected || route.course!==id){
      try{h.replaceState({...h.state,deskRound:{course:id,mode,unit:selected}},'');}catch{}
    }
    paint();
  }
  function rememberURL(){
    try{
      const visit=window.StudyDeskShell?.getLastVisit?.();
      if(visit?.pageId===document.body.dataset.deskPage){
        localStorage.setItem('study-desk:last-visit:v3',JSON.stringify({...visit,href:location.href}));
      }
    }catch{}
  }
  function address(url,push=false){
    if(location.href===url.href)return;
    try{
      const h=window.history;
      if(push)h.pushState(h.state,'',url);
      else h.replaceState(h.state,'',url);
      rememberURL();
    }catch{} // Some standalone file viewers limit history updates.
  }
  function sectionHash(hash){
    return /^#(?:outline|practice|topic-\d+|sources)$/.test(hash);
  }
  function activate(mode,unit=currentUnit,fresh=false){
    const url=new URL(location.href);
    const code={planned:'review',review:'weak'}[mode]||mode;
    url.search=mode==='unit'?'unit='+unit:'mode='+code;
    if(sectionHash(url.hash))url.hash='';
    address(url);
    begin(mode,unit,fresh);
    enter($('#sheet'),0,5);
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
    enter($('#sheet'),step*7,0);
    if(practice.getBoundingClientRect().top<$('.desk-topbar').getBoundingClientRect().bottom)focusCard();
  }
  function reveal(){
    if(!round.ids[round.index])return;
    revealed=true;
    $('#reveal').setAttribute('aria-expanded','true');
    $('#back').hidden=false;
    $('#rate').hidden=false;
    $('#reveal-area').hidden=true;
    if($('#rate').getBoundingClientRect().bottom>innerHeight){
      const top=$('#back').getBoundingClientRect().top-$('.desk-topbar').getBoundingClientRect().bottom-12;
      const needed=$('#rate').getBoundingClientRect().bottom-innerHeight+16;
      window.scrollBy(0,Math.max(0,Math.min(top,needed)));
    }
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
  // Only the local two-panel subject is a tablist. The other subjects use
  // ordinary same-course page links and a working anchor to the current card.
  function displayPanel(showOutline,animate=true){
    if(!tabs.length)return;
    const changed=practice.hidden!==showOutline;
    if(changed)stopMotion();
    practice.hidden=showOutline;
    outline.hidden=!showOutline;
    for(const tab of tabs){
      const active=tab.getAttribute('aria-controls')===(showOutline?'outline':'practice');
      tab.tabIndex=active?0:-1;
      tab.setAttribute('aria-selected',String(active));
    }
    $('#subject-tabs').classList.toggle('on-outline',showOutline);
    if(changed && animate)enter(showOutline?outline:practice,showOutline?6:-6);
  }
  function navigate(showOutline){
    const url=new URL(location.href);
    if(showOutline)url.hash='outline';
    else if(sectionHash(url.hash))url.hash='practice';
    const changed=tabs.length && practice.hidden!==showOutline;
    address(url,changed);
    displayPanel(showOutline);
    if(!showOutline)settle(outline,false);
    settle($('#sources'),false);
    window.scrollTo(0,0);
  }
  for(const el of all('nav.desk-segment a[href="#practice"],#outline-tab')){
    el.addEventListener('click',event=>{
      if(event.button!==0 || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey)return;
      event.preventDefault();
      navigate(el.id==='outline-tab');
      if(!tabs.length)practice.focus({preventScroll:true});
    });
  }
  tabs.forEach((tab,index)=>tab.addEventListener('keydown',event=>{
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    const target={ArrowLeft:(index+tabs.length-1)%tabs.length,ArrowRight:(index+1)%tabs.length,
      Home:0,End:tabs.length-1,' ':index}[event.key];
    if(!Number.isInteger(target))return;
    event.preventDefault();
    event.stopPropagation();
    tabs[target].focus({preventScroll:true});
    navigate(target===1);
  }));
  all('[data-practice]').forEach(b=>b.onclick=()=>{
    const unit=Number(b.dataset.practice);
    const same=round.mode==='unit' && round.unit===unit && round.ids[round.index];
    if(same){
      const url=new URL(location.href);
      if(sectionHash(url.hash))url.hash='';
      url.search='unit='+unit;
      address(url);
    }else activate('unit',unit);
    displayPanel(false);
    settle(outline,false);
    focusCard();
  });
  function followLink(event){
    const hash=location.hash;
    const target=sectionHash(hash) && document.getElementById(hash.slice(1));
    const topic=target && target.matches('.topic');
    displayPanel(Boolean(topic || hash==='#outline'),!!event);
    if(topic || hash==='#outline')settle(outline,true);
    if(target)settle(target,true);
    if(topic || hash==='#sources' || (!tabs.length && hash==='#outline')){
      target.scrollIntoView({block:'start'});
    }else if(event)window.scrollTo(0,0);
    if(event)rememberURL();
  }
  addEventListener('hashchange',followLink);
  addEventListener('popstate',event=>{
    const route=event.state?.deskRound;
    if(route?.course===id && validUnit(route.unit)
       && ['unit','all','quick','planned','review'].includes(route.mode)
       && (route.mode!==round.mode || route.unit!==round.unit)){
      begin(route.mode,route.unit);
    }
    // Back can change the query without changing the hash.
    followLink(event);
  });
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
    if(e.defaultPrevented || practice.hidden || e.isComposing || e.target.closest('header, #outline, #sources'))return;
    if(e.key==='Escape'&&!$('#filter-drawer').hidden){drawer(false);$('#filter-toggle').focus();return;}
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.repeat||e.target.closest('summary,a,input,select,textarea,[contenteditable]')||!$('#page-popover').hidden||!$('#filter-drawer').hidden)return;
    if(e.key==='ArrowRight'&&!$('#next').disabled)move(1);
    else if(e.key==='ArrowLeft'&&!$('#prev').disabled)move(-1);
    else if(e.key===' '&&!e.target.closest('button')&&!revealed&&round.ids[round.index])reveal();
    else if(e.key==='1'&&revealed)grade('again');
    else if(e.key==='2'&&revealed)grade('yes');
    else return;
    e.preventDefault();
  });
})();
