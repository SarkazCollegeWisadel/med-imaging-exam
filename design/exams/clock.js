  // All events use Beijing wall time. Compare instants for [start, end), even abroad.
  const byId = id => document.getElementById(id);
  const all = selector => [...document.querySelectorAll(selector)];
  const exams = Object.entries(times).map(([course, [from, to]]) => ({
    course, start: Date.parse(from), end: Date.parse(to),
    date: from.slice(0,10), hour: from.slice(11,16), until: to.slice(11,16)
  }));
  const eventFor = key => exams.find(e => e.course === key);
  const shortDate = e => Number(e.date.slice(5,7))+' 月 '+Number(e.date.slice(8))+' 日';
  const period = e => shortDate(e)+' '+e.hour+'–'+e.until;
  const day = 86400000, offset = 8*3600000;
  const localDay = ms => Math.floor((ms + offset) / day);

  // Preserve the actual links, listeners and answer state. Do not rebuild a list on every tick.
  function place(parent, nodes, before = null) {
    for (let i=nodes.length-1; i>=0; i--) {
      const node = nodes[i];
      if (node.parentElement !== parent || node.nextElementSibling !== before) parent.insertBefore(node, before);
      before = node;
    }
  }

  function watch(render) {
    let timer;
    function sync() {
      clearTimeout(timer);
      const now = Date.now();
      const today = localDay(now);
      let boundary = (today+1)*day - offset;
      for (const exam of exams) {
        exam.ended = now >= exam.end;
        exam.running = !exam.ended && now >= exam.start;
        exam.days = localDay(exam.start)-today;
        if (exam.start > now) boundary = Math.min(boundary,exam.start);
        if (exam.end > now) boundary = Math.min(boundary,exam.end);
      }
      render();
      // Wake at the boundary itself. A one-minute ceiling also handles manual clock changes.
      if (!document.hidden) timer = setTimeout(sync,Math.max(1,Math.min(60000,boundary-Date.now())));
    }
    window.addEventListener('pageshow',sync);
    window.addEventListener('focus',sync);
    document.addEventListener('visibilitychange',sync);
    window.addEventListener('pagehide',() => clearTimeout(timer));
    sync();
  }
