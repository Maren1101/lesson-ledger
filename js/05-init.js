'use strict';

  /* ---------------- interactions ---------------- */
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close]');
    if (closeBtn) {
      const dlg = document.getElementById(closeBtn.dataset.close);
      if (dlg) dlg.close();
      return;
    }

    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      location.hash = `#${navBtn.dataset.nav}`;
      return;
    }

    const rangeBtn = e.target.closest('[data-range]');
    if (rangeBtn) {
      const view = currentView();
      ui.range[view] = rangeBtn.dataset.range;
      const group = rangeBtn.parentElement;
      Array.from(group.children).forEach((b) => b.classList.toggle('on', b === rangeBtn));
      paintList(view);
      return;
    }

    const act = e.target.closest('[data-act]');
    if (act) {
      const { act: action, type, id } = act.dataset;
      if (action === 'new' && TYPES[type]) { openForm(type, null); return; }
      if (action === 'edit' && TYPES[type]) { openForm(type, id); return; }
      if (action === 'build-plan') { openPlanBuilder(); return; }
      if (action === 'build-paper') { openPaperBuilder(); return; }
      if (action === 'ai-settings') { openAISettings(); return; }
      if (action === 'doc') { openDoc(type, id); return; }
      if (action === 'fill-open') { openLessonFill(id); return; }
      if (action === 'upload-model') { openModelModal(act.dataset.kind); return; }
      if (action === 'model-del') {
        const m = state.models.find((x) => x.id === id);
        if (!m || !confirm(`Remove the model ${modelKind(m) === 'paper' ? 'paper' : 'plan'} “${m.name}”?`)) return;
        state.models = state.models.filter((x) => x.id !== id);
        if (m.file) dropTemplateFile(id);
        persist();
        render();
        return;
      }
      if (action === 'del' && TYPES[type]) {
        e.stopPropagation();
        const cfg = TYPES[type];
        if (!confirm(`Delete this ${cfg.label.toLowerCase()}? This cannot be undone.`)) return;
        state[type] = state[type].filter((x) => x.id !== id);
        persist();
        render();
        return;
      }
      if (action === 'todo-toggle') {
        const t = state.todos.find((x) => x.id === id);
        if (!t) return;
        t.done = !t.done;
        persist();
        render();
        return;
      }
      if (action === 'todo-del') {
        state.todos = state.todos.filter((x) => x.id !== id);
        persist();
        render();
        return;
      }
      if (action === 'note-del') {
        state.notes = state.notes.filter((x) => x.id !== id);
        persist();
        render();
        return;
      }
      if (action === 'note-preset') {
        const text = PRESET_QUOTES[Number(act.dataset.idx)];
        if (!text) return;
        state.notes.push({ id: uid(), tone: NOTE_TONES[state.notes.length % NOTE_TONES.length], text });
        persist();
        render();
        return;
      }
      if (action === 'samples') { loadSamples(); return; }
    }
  });

  document.addEventListener('submit', (e) => {
    const todoForm = e.target.closest('[data-todo-form]');
    if (todoForm) {
      e.preventDefault();
      const input = todoForm.querySelector('input[name="todo"]');
      const text = input.value.trim();
      if (!text) return;
      state.todos.push({ id: uid(), text, done: false });
      persist();
      render();
      const again = document.querySelector('[data-todo-form] input[name="todo"]');
      if (again) again.focus();
      return;
    }

    const noteForm = e.target.closest('[data-note-form]');
    if (noteForm) {
      e.preventDefault();
      const area = noteForm.querySelector('textarea[name="note"]');
      const text = area.value.trim();
      if (!text) return;
      state.notes.push({ id: uid(), tone: NOTE_TONES[state.notes.length % NOTE_TONES.length], text });
      persist();
      render();
      const nextArea = document.querySelector('[data-note-form] textarea');
      if (nextArea) nextArea.focus();
    }
  });

  document.addEventListener('focusout', (e) => {
    const el = e.target.closest('[data-note-edit]');
    if (!el) return;
    const note = state.notes.find((n) => n.id === el.dataset.noteEdit);
    if (!note) return;
    const text = el.textContent.trim();
    if (!text) {
      el.textContent = note.text;
      return;
    }
    if (text !== note.text) {
      note.text = text;
      persist();
    }
  });

  document.addEventListener('input', (e) => {
    const input = e.target.closest('[data-search]');
    if (!input) return;
    const type = input.dataset.search;
    ui.search[type] = input.value;
    paintList(type);
  });

  $('#addBtn').addEventListener('click', () => {
    const view = currentView();
    if (TYPES[view]) openForm(view, null);
  });

  $('#menuBtn').addEventListener('click', () => {
    $('#sidebar').classList.toggle('open');
  });

  window.addEventListener('hashchange', render);

  /* ---------------- backup ---------------- */
  $('#exportBtn').addEventListener('click', async () => {
    const data = Object.assign({}, state);
    const files = await templateFilesForBackup();
    if (Object.keys(files).length) data.modelFiles = files;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lesson-ledger-${todayISO()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  $('#importBtn').addEventListener('click', () => $('#importFile').click());

  $('#importFile').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const data = JSON.parse(String(reader.result));
        const keys = Object.keys(state).filter((k) => Array.isArray(data[k]));
        if (!keys.length) throw new Error('No planner data found in that file.');
        if (!confirm('Replace everything in this planner with the backup? Your current entries will be overwritten.')) return;
        keys.forEach((k) => { state[k] = data[k]; });
        if (data.modelFiles) await restoreTemplateFiles(data.modelFiles);
        persist();
        render();
      } catch (err) {
        alert(`That file could not be read: ${err.message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  /* ---------------- example data ---------------- */
  function loadSamples() {
    const t = todayISO();
    const d = (n) => addDays(t, n);

    const c1 = { id: uid(), name: 'Grade 7 · Social Science A', subject: 'Social Science', grade: 'Grade 7', room: 'Room 12', schedule: 'Mon, Wed, Fri · 8:00–9:00', students: 32, color: 'teal', notes: 'Map work on Fridays.' };
    const c2 = { id: uid(), name: 'Grade 8 · Social Science B', subject: 'Social Science', grade: 'Grade 8', room: 'Room 14', schedule: 'Tue, Thu · 10:00–11:00', students: 29, color: 'indigo', notes: '' };
    const c3 = { id: uid(), name: 'Grade 6 · Social Science C', subject: 'Social Science', grade: 'Grade 6', room: 'Room 9', schedule: 'Daily · 7:30–8:00', students: 34, color: 'amber', notes: 'Lively group — plan short activities.' };

    state.classes = [c1, c2, c3];

    state.models = [
      {
        id: uid(),
        name: 'School format (outcomes, warm up, activity, check)',
        text: 'Learning outcomes\nWarm up\nMain activity\nAssessment\nHomework',
        headings: ['Learning outcomes', 'Warm up', 'Main activity', 'Assessment', 'Homework'],
        kind: 'plan',
      },
      {
        id: uid(),
        name: 'School unit test format',
        kind: 'paper',
        text: 'XYZ Public School\nUnit Test — Social Science\nClass: ___    Time: ___    Maximum marks: ___\nName: ____________    Roll no: ____\n\nGeneral instructions:\n1. All questions are compulsory.\n2. Write neatly and number your answers correctly.\n\nSECTION A — Objective (1 mark each)\n1. Question… (a) … (b) … (c) … (d) …\n\nSECTION B — Short answer (3 marks each)\n\nSECTION C — Long answer (5 marks each)\n\n*** All the best ***',
      },
    ];

    state.lessons = [
      { id: uid(), topic: 'Climates of India — the monsoon', classId: c1.id, date: t, duration: '45 minutes', status: 'Planned', chapter: 'Ch 3 · Climates of India (NCERT)', objectives: 'By the end of this lesson, students will be able to explain why India has different climates, locate the monsoon regions on a map and give one example of how the monsoon affects farming.', activities: 'Warm-up (5 min): weather diary check.\nTeach (15 min): climate and monsoon on the map.\nPair work (12 min): compare two climate regions.\nShare (8 min): pairs report.\nWrap-up (5 min): exit ticket.', materials: 'NCERT textbook, outline map of India, weather diary, board.\nPDF: https://ncert.nic.in/textbook/pdf/gees103.pdf', assessment: 'Exit ticket: two short questions and one map question, collected at the door.', homework: 'Read the chapter section again and mark the monsoon regions on an outline map.' },
      { id: uid(), topic: 'Natural resources and their use', classId: c2.id, date: d(1), duration: '50 minutes', status: 'Planned', chapter: 'Ch 1 · Natural Resources and Their Use (NCERT)', objectives: 'Students can sort resources into renewable and non-renewable and explain one way to use them better.', activities: 'Warm-up (5 min) picture sort, teach (20 min), group poster (15 min), share (10 min).', materials: 'Textbook, picture cards, chart paper.', assessment: '', homework: '' },
      { id: uid(), topic: 'Locating places on the Earth', classId: c3.id, date: d(3), duration: '40 minutes', status: 'Planned', chapter: 'Ch 1 · Locating Places on the Earth (NCERT)', objectives: '', activities: '', materials: '', assessment: '', homework: '' },
      { id: uid(), topic: 'The Rise of Empires — review', classId: c1.id, date: d(-4), duration: '45 minutes', status: 'Taught', chapter: 'Ch 5 · The Rise of Empires (NCERT)', objectives: 'Students can place the main empires in order on a timeline and name one achievement of each.', activities: 'Timeline race (10 min), source questions (20 min), quiz (10 min), wrap (5 min).', materials: 'Textbook, timeline strip, source sheet.', assessment: 'Ten-question quiz.', homework: 'Finish the timeline strip.' },
    ];

    const chIds = ['gees1-03', 'gees1-02'];
    state.assignments = [
      {
        id: uid(), title: 'Unit test 2 — Weather and climate', kind: 'Unit test', subject: 'Social Science', grade: 'Grade 7',
        classId: c1.id, due: d(2), status: 'Assigned', totalMarks: 40, pattern: 'MCQ + theory',
        marks: suggestMarks(40, 'MCQ + theory'), chapterIds: chIds,
        chapters: chIds.map(chapterLabel).join(', '),
      },
      {
        id: uid(), title: 'Weekly class test — Natural resources', kind: 'Weekly class test', subject: 'Social Science', grade: 'Grade 8',
        classId: c2.id, due: d(5), status: 'Assigned', totalMarks: 20, pattern: 'Fully MCQ',
        marks: suggestMarks(20, 'Fully MCQ'), chapterIds: ['hees1-01'],
        chapters: chapterLabel('hees1-01'),
      },
      {
        id: uid(), title: 'End term exam — half the book', kind: 'End term exam', subject: 'Social Science', grade: 'Grade 6',
        classId: c3.id, due: d(21), status: 'Draft', totalMarks: 80, pattern: 'MCQ + theory',
        marks: suggestMarks(80, 'MCQ + theory'), chapterIds: ['fees1-01', 'fees1-02', 'fees1-03'],
        chapters: ['fees1-01', 'fees1-02', 'fees1-03'].map(chapterLabel).join(', '),
      },
      {
        id: uid(), title: 'Map work practice', kind: 'Assignment', subject: 'Social Science', grade: 'Grade 7',
        classId: c1.id, due: d(-3), status: 'Collected', totalMarks: 10, pattern: 'Fully theory',
        marks: suggestMarks(10, 'Fully theory'), chapterIds: ['gees1-01'],
        chapters: chapterLabel('gees1-01'),
      },
    ];

    state.todos = [
      { id: uid(), text: 'Print the Grade 7 unit test paper', done: false },
      { id: uid(), text: 'Send the parents’ meeting note to the class group', done: false },
      { id: uid(), text: 'Collect map work notebooks', done: true },
      { id: uid(), text: 'Ask the lab for display boards for culmination day', done: false },
    ];

    state.notes = [
      { id: uid(), tone: 'amber', text: 'You do not have to be perfect to be a great teacher.' },
      { id: uid(), tone: 'rose', text: 'One lesson at a time. You are doing fine.' },
      { id: uid(), tone: 'sage', text: 'A calm class starts with a calm teacher.' },
    ];

    state.meetings = [
      { id: uid(), title: 'Parent conference: J. Alvarez', date: d(4), time: '15:30', people: 'Mrs. Alvarez and class teacher', location: 'Room 12', agenda: 'Progress in social science, notebook routine, extra support options.', notes: '' },
      { id: uid(), title: 'Social Science department meeting', date: d(6), time: '13:00', people: 'SST team', location: 'Staff room', agenda: 'Term 2 assessment plan, culmination day plans.', notes: '' },
      { id: uid(), title: 'Mentoring check-in', date: d(-2), time: '16:00', people: 'New teacher, Mr. Santos', location: 'Room 12', agenda: 'Classroom management, first month review.', notes: 'Needs help with map work activities.' },
    ];

    state.events = [
      { id: uid(), title: 'Parents’ Meeting', category: 'Parents meeting', date: d(4), time: '17:00', location: 'School hall', notes: 'Bring printed grade summaries and term calendar.' },
      { id: uid(), title: 'Culmination Day', category: 'Culmination day', date: d(12), time: '08:00', location: 'Gymnasium', notes: 'Grade 7 social science booth — maps, models, student guides.' },
      { id: uid(), title: 'Social science fair set-up', category: 'Assembly', date: d(11), time: '14:00', location: 'Gymnasium', notes: 'Tables booked; borrow display boards.' },
    ];

    persist();
    location.hash = '#today';
    render();
  }

  /* ---------------- go ---------------- */
  loadAI();
  load();
  if (!location.hash) location.hash = '#today';
  render();
