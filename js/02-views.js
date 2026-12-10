'use strict';

  /* ---------------- aggregated feed ---------------- */
  function allItems() {
    const rows = [];
    state.lessons.forEach((l) => rows.push({
      type: 'lessons', id: l.id, date: l.date, time: '', title: l.topic || 'Untitled lesson',
      sub: className(l.classId) || l.duration || '', status: l.status,
    }));
    state.assignments.forEach((a) => rows.push({
      type: 'assignments', id: a.id, date: a.due, time: '', title: a.title || 'Untitled test',
      sub: [a.kind, a.subject].filter(Boolean).join(' · ') || className(a.classId), status: a.status,
    }));
    state.meetings.forEach((m) => rows.push({
      type: 'meetings', id: m.id, date: m.date, time: m.time || '', title: m.title || 'Untitled meeting',
      sub: m.people || m.location || '', status: '',
    }));
    state.events.forEach((e) => rows.push({
      type: 'events', id: e.id, date: e.date, time: e.time || '', title: e.title || 'Untitled event',
      sub: e.category || e.location || '', status: '',
    }));
    return rows.filter((r) => r.date).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  }

  function timelineRow(r) {
    const when = r.time ? fmtTime(r.time) : relLabel(r.date);
    return `<div class="tl-row" data-act="edit" data-type="${r.type}" data-id="${esc(r.id)}">
      <div class="tl-when">${esc(when)}</div>
      <div class="tl-dot t-${r.type}"></div>
      <div class="tl-body">
        <p class="tl-title">${esc(r.title)}</p>
        <p class="tl-meta">
          <span class="tag t-${r.type}">${esc(TYPES[r.type].label)}</span>
          ${r.sub ? `<span>${esc(r.sub)}</span>` : ''}
          ${r.date !== todayISO() ? `<span class="dot">·</span><span>${esc(relLabel(r.date))}</span>` : ''}
          ${r.status ? `<span class="dot">·</span><span>${esc(r.status)}</span>` : ''}
        </p>
      </div>
    </div>`;
  }

  /* ---------------- views ---------------- */
  const stat = (label, value, note) => `<div class="card stat">
    <p class="stat-label">${esc(label)}</p>
    <p class="stat-value">${esc(value)}</p>
    <p class="stat-note">${esc(note)}</p>
  </div>`;

  function welcomeHTML() {
    return `<section class="card welcome">
      <p class="eyebrow">Welcome</p>
      <h2>One place for your whole teaching week.</h2>
      <p>Lesson plans, classes, tests and assignments, meetings and the big dates like culmination day or parents’ meetings — kept together instead of spread across notebooks and sticky notes.</p>
      <div class="btn-row">
        <button class="btn primary" type="button" data-act="new" data-type="classes">Add your first class</button>
        <button class="btn ghost" type="button" data-act="samples">Load example data</button>
      </div>
      <div class="steps">
        <div class="step"><strong>1 · Set up classes</strong><span>Each class gets a colour, a room and a schedule.</span></div>
        <div class="step"><strong>2 · Plan and check lessons</strong><span>A full draft, then a checklist before you teach.</span></div>
        <div class="step"><strong>3 · Plan tests</strong><span>Pick NCERT chapters and the mark split.</span></div>
      </div>
    </section>`;
  }

  function dashboardHTML() {
    const t = todayISO();
    const total = ['classes', 'lessons', 'assignments', 'meetings', 'events']
      .reduce((n, k) => n + state[k].length, 0);
    if (!total) return welcomeHTML();

    const all = allItems();
    const todays = all.filter((r) => r.date === t);
    const upcoming = all.filter((r) => r.date > t).slice(0, 8);

    const weekStart = mondayOf(t);
    const weekEnd = addDays(weekStart, 6);
    const lessonsThisWeek = state.lessons.filter((l) => l.date >= weekStart && l.date <= weekEnd).length;
    const dueSoon = state.assignments.filter((a) => a.due && a.due >= t && a.due <= addDays(t, 7) && a.status !== 'Graded').length;
    const month = t.slice(0, 7);
    const monthEvents = state.events.filter((e) => (e.date || '').startsWith(month)).length;
    const learners = state.classes.reduce((n, c) => n + (Number(c.students) || 0), 0);

    const weekLabel = `${fmt(weekStart, { month: 'short', day: 'numeric' })} – ${fmt(weekEnd, { month: 'short', day: 'numeric' })}`;

    return `<section class="hero card">
      <div>
        <p class="eyebrow">${esc(longDate(t))} · ${new Date().getFullYear()}</p>
        <h2>Here is your day at a glance.</h2>
        <p class="hero-sub">${todays.length
          ? `${todays.length} thing${todays.length === 1 ? '' : 's'} on the schedule today.`
          : 'Nothing scheduled today — a good day to plan ahead.'}</p>
      </div>
      <div class="quick">
        <button class="btn ghost" type="button" data-act="new" data-type="lessons">+ Lesson</button>
        <button class="btn ghost" type="button" data-act="new" data-type="assignments">+ Test</button>
        <button class="btn ghost" type="button" data-act="new" data-type="meetings">+ Meeting</button>
        <button class="btn ghost" type="button" data-act="new" data-type="events">+ Event</button>
      </div>
    </section>

    <div class="stats">
      ${stat('Classes', state.classes.length, learners ? `${learners} students in total` : 'Add your first class')}
      ${stat('Lessons this week', lessonsThisWeek, weekLabel)}
      ${stat('Tests due', dueSoon, 'in the next 7 days')}
      ${stat('Events this month', monthEvents, monthName(t))}
    </div>

    <div class="dash-grid">
      ${todosHTML()}
      ${deadlinesHTML()}
    </div>

    <section class="block">
      <div class="block-head"><h3>Today</h3><span class="count">${todays.length}</span></div>
      ${todays.length
        ? `<div class="tl">${todays.map(timelineRow).join('')}</div>`
        : '<p class="muted-note">Your day is clear. Today’s lessons, meetings and events will appear here.</p>'}
    </section>

    <section class="block">
      <div class="block-head"><h3>Coming up</h3><button class="link-btn" type="button" data-nav="events">All events</button></div>
      ${upcoming.length
        ? `<div class="tl">${upcoming.map(timelineRow).join('')}</div>`
        : '<p class="muted-note">Nothing on the horizon yet. Add a date like culmination day to see the term ahead.</p>'}
    </section>

    ${boardHTML()}
    ${followUpsHTML()}`;
  }

  /* ---------------- quick to-do ---------------- */
  function todosHTML() {
    const openCount = state.todos.filter((t) => !t.done).length;
    return `<section class="card panel-card">
      <div class="block-head"><h3>Quick to-do</h3><span class="count">${openCount} open</span></div>
      <form class="todo-add" data-todo-form autocomplete="off">
        <input name="todo" type="text" placeholder="Add a quick task…" aria-label="New task">
        <button class="btn primary" type="submit">Add</button>
      </form>
      ${state.todos.length
        ? `<ul class="todo quick">${state.todos.map((t) => `<li class="todo-row${t.done ? ' done' : ''}">
            <button class="tick" type="button" data-act="todo-toggle" data-id="${esc(t.id)}" aria-label="${t.done ? 'Mark as not done' : 'Mark as done'}">${t.done ? '✓' : ''}</button>
            <span class="todo-text">${esc(t.text)}</span>
            <button class="icon-btn del" type="button" data-act="todo-del" data-id="${esc(t.id)}" aria-label="Delete task">✕</button>
          </li>`).join('')}</ul>`
        : '<p class="hint">Nothing on the list. Add the next small thing you must do.</p>'}
    </section>`;
  }

  /* ---------------- deadlines and meetings ---------------- */
  function deadlinesHTML() {
    const t = todayISO();
    const rows = [];
    state.assignments.forEach((a) => {
      if (a.due && a.status !== 'Graded') rows.push({ id: a.id, date: a.due, title: a.title || 'Test', sub: a.kind || 'Test', type: 'assignments' });
    });
    state.meetings.forEach((m) => {
      if (m.date) rows.push({ id: m.id, date: m.date, title: m.title || 'Meeting', sub: m.time ? fmtTime(m.time) : 'Meeting', type: 'meetings' });
    });
    state.events.forEach((e) => {
      if ((e.category || '') === 'Exam') rows.push({ id: e.id, date: e.date, title: e.title || 'Exam', sub: 'Exam', type: 'events' });
    });
    rows.sort((a, b) => a.date.localeCompare(b.date));
    const next = rows.filter((r) => r.date >= t).slice(0, 6);

    return `<section class="card panel-card">
      <div class="block-head"><h3>Deadlines &amp; meetings</h3><span class="count">${next.length}</span></div>
      ${next.length
        ? `<ul class="deadline-list">${next.map((r) => `<li class="deadline-row" data-act="edit" data-type="${r.type}" data-id="${esc(r.id)}">
            ${dateChip(r.date)}
            <div class="deadline-main">
              <p class="deadline-title">${esc(r.title)}</p>
              <p class="deadline-meta"><span class="tag t-${r.type}">${esc(r.sub)}</span><span>${esc(relLabel(r.date))}</span></p>
            </div>
          </li>`).join('')}</ul>`
        : '<p class="hint">No deadlines ahead. Add a test date or a meeting to see it here.</p>'}
    </section>`;
  }

  /* ---------------- pin-up board ---------------- */
  function boardHTML() {
    const notes = state.notes;
    return `<section class="block board-block">
      <div class="block-head"><h3>Pin-up board</h3><span class="count">${notes.length}</span>
        <span class="board-note">A kind sentence for you, on a hard day.</span>
      </div>
      <div class="board">
        ${notes.map((n, i) => `<article class="sticky t-${esc(n.tone || NOTE_TONES[i % NOTE_TONES.length])}">
          <button class="sticky-del" type="button" data-act="note-del" data-id="${esc(n.id)}" aria-label="Remove note">✕</button>
          <p class="sticky-text" contenteditable="true" spellcheck="false" data-note-edit="${esc(n.id)}">${esc(n.text)}</p>
        </article>`).join('')}
        <article class="sticky add-note">
          <p class="sticky-label">Add a note</p>
          <form data-note-form autocomplete="off">
            <textarea name="note" rows="3" placeholder="Write one encouraging sentence…" aria-label="New sticky note"></textarea>
            <button class="btn primary small" type="submit">Pin it</button>
          </form>
          ${notes.length ? '' : `<p class="sticky-try">Try one:</p>${PRESET_QUOTES.map((q, i) => `<button class="preset-btn" type="button" data-act="note-preset" data-idx="${i}">${esc(q)}</button>`).join('')}`}
        </article>
      </div>
      <p class="hint board-hint">Click a note to change its words. Notes are saved in this browser with the rest of your planner.</p>
    </section>`;
  }

  function followUpsHTML() {
    const t = todayISO();
    const overdue = state.assignments.filter((a) => a.due && a.due < t && a.status !== 'Graded');
    const unmarked = state.lessons.filter((l) => l.date < t && l.status === 'Planned');
    const unchecked = state.lessons.filter((l) => l.date >= t && !isPlanReady(l));
    const items = [];
    overdue.slice(0, 4).forEach((a) => items.push({
      type: 'assignments', id: a.id,
      text: `${a.title || 'Test'} — due ${relLabel(a.due).toLowerCase()}, still ${(a.status || 'open').toLowerCase()}`,
    }));
    unmarked.slice(0, 4).forEach((l) => items.push({
      type: 'lessons', id: l.id,
      text: `${l.topic || 'Lesson'} — was planned for ${relLabel(l.date).toLowerCase()}`,
    }));
    unchecked.slice(0, 3).forEach((l) => items.push({
      type: 'lessons', id: l.id,
      text: `${l.topic || 'Lesson'} — plan check not complete`,
    }));

    if (!items.length) {
      return `<section class="block"><div class="block-head"><h3>Needs a look</h3></div>
        <p class="muted-note">All caught up — nothing overdue, nothing left unmarked.</p></section>`;
    }
    return `<section class="block">
      <div class="block-head"><h3>Needs a look</h3><span class="count">${items.length}</span></div>
      <ul class="todo">${items.map((i) => `<li>
        <button class="todo-item" type="button" data-act="edit" data-type="${i.type}" data-id="${esc(i.id)}">
          <span class="todo-dot t-${i.type}"></span><span>${esc(i.text)}</span>
        </button></li>`).join('')}</ul>
    </section>`;
  }

  /* ---------------- list views ---------------- */
  function searchText(type, item) {
    return TYPES[type].fields
      .map((f) => (f.type === 'class' ? className(item.classId) : (item[f.key] ?? '')))
      .map((v) => (Array.isArray(v) ? v.map(chapterLabel).join(' ') : v))
      .join(' ')
      .toLowerCase();
  }

  function emptyState(type) {
    const cfg = TYPES[type];
    return `<div class="card empty">
      <div class="empty-icon" aria-hidden="true">${cfg.icon}</div>
      <h3>No ${cfg.plural.toLowerCase()} yet</h3>
      <p>${esc(cfg.emptyHint)}</p>
      <button class="btn primary" type="button" data-act="new" data-type="${type}">Add ${cfg.label.toLowerCase()}</button>
    </div>`;
  }

  function filtered(type) {
    const cfg = TYPES[type];
    const term = (ui.search[type] || '').trim().toLowerCase();
    const range = ui.range[type] || 'upcoming';
    const t = todayISO();
    let items = state[type].slice();

    if (term) items = items.filter((it) => searchText(type, it).includes(term));

    if (cfg.dateKey) {
      const k = cfg.dateKey;
      if (range === 'upcoming') {
        items = items.filter((it) => !it[k] || it[k] >= t);
        items.sort((a, b) => String(a[k] || '0000').localeCompare(String(b[k] || '0000')));
      } else if (range === 'past') {
        items = items.filter((it) => it[k] && it[k] < t);
        items.sort((a, b) => String(b[k]).localeCompare(String(a[k])));
      } else {
        items.sort((a, b) => String(a[k] || '0000').localeCompare(String(b[k] || '0000')));
      }
    }
    return items;
  }

  function itemCard(type, item) {
    const cfg = TYPES[type];
    const cls = item.classId ? classOf(item.classId) : null;
    const tone = cls && cls.color ? cls.color : 'slate';
    let title = '';
    let meta = [];
    let status = '';
    let detail = '';
    let extraPill = '';

    if (type === 'lessons') {
      title = item.topic || 'Untitled lesson';
      meta = [relLabel(item.date), item.duration, item.chapter].filter(Boolean);
      status = item.status;
      detail = item.objectives;
      if (!isPlanReady(item)) extraPill = '<span class="pill warn">Check the plan</span>';
    } else if (type === 'assignments') {
      title = item.title || 'Untitled test';
      meta = [
        item.due ? `Due ${relLabel(item.due).toLowerCase()}` : 'No date',
        item.kind, item.subject, item.totalMarks ? `${item.totalMarks} marks` : '',
      ].filter(Boolean);
      status = item.status;
      detail = [item.chapters || (item.chapterIds || []).map(chapterLabel).join(', '), item.marks].filter(Boolean).join(' · ');
    } else if (type === 'meetings') {
      title = item.title || 'Untitled meeting';
      meta = [relLabel(item.date) + (item.time ? ` · ${fmtTime(item.time)}` : ''), item.people, item.location].filter(Boolean);
      detail = item.agenda || item.notes;
    } else {
      title = item.title || 'Untitled event';
      meta = [relLabel(item.date) + (item.time ? ` · ${fmtTime(item.time)}` : ''), item.category, item.location].filter(Boolean);
      detail = item.notes;
    }

    return `<article class="card item c-${tone}" data-act="edit" data-type="${type}" data-id="${esc(item.id)}">
      ${dateChip(item[cfg.dateKey])}
      <div class="item-main">
        <div class="item-head">
          <h3>${esc(title)}</h3>
          <span class="pills">${extraPill}${status ? `<span class="pill ${pillTone(status)}">${esc(status)}</span>` : ''}</span>
        </div>
        <p class="item-meta">
          ${cls ? `<span class="chip c-${tone}">${esc(cls.name)}</span>` : ''}
          ${meta.map((m) => `<span>${esc(m)}</span>`).join('')}
        </p>
        ${detail ? `<p class="item-detail">${esc(detail)}</p>` : ''}
      </div>
      <div class="item-actions">
        ${type === 'lessons' || type === 'assignments'
          ? `${type === 'lessons' && item.fill ? `<button class="icon-btn" type="button" data-act="fill-open" data-id="${esc(item.id)}" title="Your school format, filled in">▦</button>` : ''}<button class="icon-btn" type="button" data-act="doc" data-type="${type}" data-id="${esc(item.id)}" title="Preview and download">⭳</button>`
          : ''}
        <button class="icon-btn" type="button" data-act="edit" data-type="${type}" data-id="${esc(item.id)}" title="Edit">✎</button>
        <button class="icon-btn del" type="button" data-act="del" data-type="${type}" data-id="${esc(item.id)}" title="Delete">✕</button>
      </div>
    </article>`;
  }

  function listItemsHTML(type) {
    const items = filtered(type);
    const term = (ui.search[type] || '').trim();
    if (!items.length) {
      if (term) return `<p class="muted-note">Nothing matches “${esc(term)}”.</p>`;
      if ((ui.range[type] || 'upcoming') === 'past' && state[type].length) {
        return '<p class="muted-note">Nothing in the past yet.</p>';
      }
      return emptyState(type);
    }
    return `<div class="list">${items.map((it) => itemCard(type, it)).join('')}</div>`;
  }

  function modelChips(kind) {
    const list = modelsOf(kind);
    if (!list.length) return '';
    return `<div class="model-chips"><span class="model-chips-lbl">${kind === 'paper' ? 'Model papers:' : 'Model plans:'}</span>${list.map((m) => `<span class="model-chip">
      <span>${esc(m.name)}</span>${m.file && m.file.kind ? `<span class="model-file" title="The AI fills this ${m.file.kind === 'pdf' ? 'PDF' : 'Word'} file in its own format">${m.file.kind === 'pdf' ? 'PDF' : 'DOCX'} form</span>` : ''}
      <button class="icon-btn del tiny" type="button" data-act="model-del" data-id="${esc(m.id)}" title="Remove">✕</button>
    </span>`).join('')}</div>`;
  }

  function lessonToolsHTML() {
    return `<section class="card planner">
      <div class="planner-text">
        <p class="eyebrow">Plan and check</p>
        <h3>Build a plan, then check it before class</h3>
        <p class="hint">The AI writes a full draft from your topic, chapter, grade and lesson length. Upload your school's model plan (Word, PDF or text) once and every draft follows it. Then check the plan, edit it, and download it as Word or PDF.</p>
        ${modelChips('plan')}
      </div>
      <div class="btn-row">
        <button class="btn primary" type="button" data-act="build-plan">Build a lesson plan</button>
        <button class="btn ghost" type="button" data-act="upload-model" data-kind="plan">Upload a model plan</button>
      </div>
    </section>`;
  }

  function testsToolsHTML() {
    return `<section class="card planner">
      <div class="planner-text">
        <p class="eyebrow">Plan and write</p>
        <h3>Build a test paper from the chapters</h3>
        <p class="hint">Pick the subject, type of test, chapters and how the marks are split. The AI writes the question paper and an answer key. Upload your school's model paper and the AI follows its layout. Edit it here, then download it as Word or PDF.</p>
        ${modelChips('paper')}
      </div>
      <div class="btn-row">
        <button class="btn primary" type="button" data-act="build-paper">Build a test paper</button>
        <button class="btn ghost" type="button" data-act="upload-model" data-kind="paper">Upload a model paper</button>
        <button class="btn ghost" type="button" data-act="ai-settings">AI settings</button>
      </div>
    </section>`;
  }

  function classCard(c) {
    const plans = state.lessons.filter((l) => l.classId === c.id).length;
    const open = state.assignments.filter((a) => a.classId === c.id && a.status !== 'Graded').length;
    const facts = [
      c.room ? ['Room', c.room] : null,
      c.schedule ? ['Meets', c.schedule] : null,
      ['Students', c.students || '—'],
      ['Lesson plans', plans],
      ['Open tests', open],
    ].filter(Boolean);

    return `<article class="card class-card c-${c.color || 'slate'}" data-act="edit" data-type="classes" data-id="${esc(c.id)}">
      <div class="class-top"><h3>${esc(c.name || 'Untitled class')}</h3></div>
      <p class="item-meta">${[c.subject, c.grade].filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('') || '<span>No subject yet</span>'}</p>
      <dl class="class-facts">
        ${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}
      </dl>
      <div class="item-actions">
        <button class="icon-btn del" type="button" data-act="del" data-type="classes" data-id="${esc(c.id)}" title="Delete">✕</button>
      </div>
    </article>`;
  }

  function classesHTML() {
    if (!state.classes.length) return emptyState('classes');
    const items = state.classes.slice().sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    return `<div class="grid cards">${items.map(classCard).join('')}</div>`;
  }

  function listViewHTML(type) {
    if (type === 'classes') return classesHTML();
    const cfg = TYPES[type];
    const range = ui.range[type] || 'upcoming';
    const seg = [['upcoming', 'Upcoming'], ['past', 'Past'], ['all', 'All']]
      .map(([k, l]) => `<button type="button" data-range="${k}" class="${range === k ? 'on' : ''}">${l}</button>`)
      .join('');

    return `${type === 'lessons' ? lessonToolsHTML() : ''}${type === 'assignments' ? testsToolsHTML() : ''}
    <div class="toolbar">
      <label class="search"><span aria-hidden="true">⌕</span>
        <input type="search" data-search="${type}" value="${esc(ui.search[type] || '')}" placeholder="Search ${cfg.plural.toLowerCase()}" aria-label="Search ${cfg.plural.toLowerCase()}">
      </label>
      <div class="seg" role="group" aria-label="Filter by date">${seg}</div>
    </div>
    <div id="listBody">${listItemsHTML(type)}</div>`;
  }

  /* ---------------- page chrome ---------------- */
  const VIEWS = {
    today: {
      title: 'Today',
      sub: () => fmt(todayISO(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }),
    },
    lessons: {
      title: 'Lesson plans',
      sub: () => `${state.lessons.length} in total · ${state.lessons.filter((l) => l.date >= todayISO() && !isPlanReady(l)).length} need a plan check`,
    },
    classes: {
      title: 'Classes',
      sub: () => `${state.classes.length} class${state.classes.length === 1 ? '' : 'es'} · ${state.classes.reduce((n, c) => n + (Number(c.students) || 0), 0)} students`,
    },
    assignments: {
      title: 'Tests & assignments',
      sub: () => `${state.assignments.filter((a) => a.status !== 'Graded').length} still open · ${state.assignments.filter((a) => a.status === 'Graded').length} graded`,
    },
    meetings: {
      title: 'Meetings',
      sub: () => `${state.meetings.length} logged · ${state.meetings.filter((m) => m.date >= todayISO()).length} coming up`,
    },
    events: {
      title: 'Events',
      sub: () => `${state.events.length} logged · ${state.events.filter((e) => e.date >= todayISO()).length} ahead`,
    },
  };

  const currentView = () => {
    const h = location.hash.replace(/^#\/?/, '');
    return VIEWS[h] ? h : 'today';
  };

  function paintNav(view) {
    $('#nav').innerHTML = NAV.map((n) => {
      const count = n.view === 'today' ? null : state[n.view].length;
      return `<button class="nav-btn ${n.view === view ? 'on' : ''}" type="button" data-nav="${n.view}">
        <span class="ico" aria-hidden="true">${n.icon}</span>
        <span class="lbl">${n.label}</span>
        ${count ? `<span class="n">${count}</span>` : ''}
      </button>`;
    }).join('');
  }

  function paintList(type) {
    const body = $('#listBody');
    if (body) body.innerHTML = listItemsHTML(type);
  }

  function render() {
    const view = currentView();
    paintNav(view);
    const meta = VIEWS[view];
    $('#pageTitle').textContent = meta.title;
    $('#pageSub').textContent = meta.sub();
    $('#addBtn').hidden = view === 'today';
    $('#addBtn').textContent = view === 'today' ? '+ New' : `+ New ${TYPES[view].label.toLowerCase()}`;
    $('#addBtn').dataset.type = view;
    $('#view').innerHTML = view === 'today' ? dashboardHTML() : listViewHTML(view);
    $('#sidebar').classList.remove('open');
    window.scrollTo({ top: 0 });
  }

