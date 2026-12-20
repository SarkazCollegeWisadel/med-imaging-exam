  const active = byId('supplement-active');
  const archive = byId('supplement-archive');
  const finished = byId('supplement-ended');
  let count;
  watch(() => {
    const done = exams.filter(e => e.ended).reverse();
    if (count === done.length) return;
    count = done.length;
    const focus = document.activeElement;
    const moveFocus = done.some(e => active.contains(byId(e.course)) && byId(e.course).contains(focus));
    place(active,exams.filter(e => !e.ended).map(e => byId(e.course)));
    place(finished,done.map(e => byId(e.course)));
    archive.hidden = !count;
    archive.querySelector('summary').textContent = '已考归档 · '+count+' 科';
    byId('supplement-note').textContent = count===exams.length ?
      '三科考试都已结束。可从归档继续练习。' : '按需选练，和原题主线分开记录。';
    if (moveFocus) archive.querySelector('summary').focus({preventScroll:true});
  });
  function findCourse() {
    const card = byId(location.hash.slice(1));
    if (!card || !finished.contains(card)) return;
    if (window.StudyDeskShell) window.StudyDeskShell.setDetailsOpen(archive,true,{animate:false});
    else archive.open=true;
    requestAnimationFrame(() => card.scrollIntoView({block:'start'}));
  }
  window.addEventListener('hashchange',findCourse);
  findCourse();
