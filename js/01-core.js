'use strict';


  const KEY = 'lessonLedger.v1';

  /* ---------------- little helpers ---------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) =>
    String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));

  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-3);
  const pad = (n) => String(n).padStart(2, '0');
  const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const todayISO = () => isoOf(new Date());
  const dateOf = (iso) => {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  const addDays = (iso, n) => { const d = dateOf(iso); d.setDate(d.getDate() + n); return isoOf(d); };
  const dayDiff = (a, b) => Math.round((dateOf(b) - dateOf(a)) / 86400000);
  const fmt = (iso, opts) => (iso ? dateOf(iso).toLocaleDateString(undefined, opts) : '');
  const shortDate = (iso) => fmt(iso, { weekday: 'short', month: 'short', day: 'numeric' });
  const longDate = (iso) => fmt(iso, { weekday: 'long', month: 'long', day: 'numeric' });
  const monthName = (iso) => fmt(iso, { month: 'long' });

  function relLabel(iso) {
    if (!iso) return 'No date';
    const diff = dayDiff(todayISO(), iso);
    if (diff === 0) return 'Today';
    if (diff === 1) return 'Tomorrow';
    if (diff === -1) return 'Yesterday';
    if (diff > 1 && diff < 7) return `In ${diff} days`;
    if (diff < -1 && diff > -7) return `${-diff} days ago`;
    return shortDate(iso);
  }

  function fmtTime(v) {
    if (!v) return '';
    const [h, m] = v.split(':').map(Number);
    return new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }

  const cap = (s) => String(s).charAt(0).toUpperCase() + String(s).slice(1);
  const PALETTE = ['teal', 'amber', 'rose', 'indigo', 'sage', 'plum', 'slate'];
  const NOTE_TONES = ['amber', 'rose', 'sage', 'indigo'];
  const PRESET_QUOTES = [
    'Small steps every day.',
    'You do not have to be perfect to be a great teacher.',
    'One lesson at a time. You are doing fine.',
  ];

  /* ---------------- NCERT Social Science chapters (Grade 6–8) ---------------- */
  const NCERT_PARTS = {
    'Grade 6': [
      {
        part: 'Exploring Society: India and Beyond · one book',
        code: 'fees1',
        start: 1,
        titles: [
          'Locating Places on the Earth',
          'Oceans and Continents',
          'Landforms and Life',
          'Timeline and Sources of History',
          'India, That Is Bharat',
          'The Beginnings of Indian Civilisation',
          "India's Cultural Roots",
          'Unity in Diversity, or Many in the One',
          'Family and Community',
          'Grassroots Democracy — Part 1: Governance',
          'Grassroots Democracy — Part 2: Local Government in Rural Areas',
          'Grassroots Democracy — Part 3: Local Government in Urban Areas',
          'The Value of Work',
          'Economic Activities Around Us',
        ],
      },
    ],
    'Grade 7': [
      {
        part: 'Part 1 · Chapters 1–12',
        code: 'gees1',
        start: 1,
        titles: [
          'Geographical Diversity of India',
          'Understanding the Weather',
          'Climates of India',
          'New Beginnings: Cities and States',
          'The Rise of Empires',
          'The Age of Reorganisation',
          'The Gupta Era: An Age of Tireless Creativity',
          'How the Land Becomes Sacred',
          'From the Rulers to the Ruled: Types of Governments',
          'The Constitution of India — An Introduction',
          'From Barter to Money',
          'Understanding Markets',
        ],
      },
      {
        part: 'Part 2 · Chapters 13–20',
        code: 'gees2',
        start: 13,
        titles: [
          'The Story of Indian Farming',
          'India and Her Neighbours',
          'Empires and Kingdoms: 6th to 10th Centuries',
          'Turning Tides: 11th and 12th Centuries',
          'India, a Home to Many',
          'The State, the Government, and You',
          "Infrastructure: Engine of India's Development",
          'Banks and the Magic of Finance',
        ],
      },
    ],
    'Grade 8': [
      {
        part: 'Part 1 · Chapters 1–7',
        code: 'hees1',
        start: 1,
        titles: [
          'Natural Resources and Their Use',
          "Reshaping India's Political Map",
          'The Rise of the Marathas',
          'The Colonial Era in India',
          "Universal Franchise and India's Electoral System",
          'The Parliamentary System: Legislature and Executive',
          'Factors of Production',
        ],
      },
      {
        part: 'Part 2 · Chapters 8–15',
        code: 'hees2',
        start: 8,
        titles: [
          'World Geography: Some Glimpses',
          "India's Long Road to Independence",
          'A Journey Through Indian Architecture',
          'The Role of the Judiciary in Our Society',
          'Citizenship: Rights and Duties',
          'Dynamics of Population',
          "India's Urban Landscape",
          'Cultural Currents: 13th to 17th Centuries',
        ],
      },
    ],
  };

  const GRADES = ['Grade 6', 'Grade 7', 'Grade 8'];

  const chapterPdf = (code, local) => `https://ncert.nic.in/textbook/pdf/${code}${pad(local)}.pdf`;
  const chapterBookLink = (code, count) => `https://ncert.nic.in/textbook.php?${code}=0-${count}`;

  const CHAPTER_INDEX = {};
  Object.keys(NCERT_PARTS).forEach((grade) => {
    NCERT_PARTS[grade].forEach((part) => {
      part.titles.forEach((title, i) => {
        const id = `${part.code}-${pad(i + 1)}`;
        CHAPTER_INDEX[id] = {
          id, grade, book: part.part, no: part.start + i, title,
          url: chapterPdf(part.code, i + 1),
        };
      });
    });
  });

  const chapterLabel = (id) => {
    const c = CHAPTER_INDEX[id];
    return c ? `Ch ${c.no} · ${c.title}` : '';
  };
  const chaptersOfGrade = (grade) => Object.keys(CHAPTER_INDEX).filter((id) => CHAPTER_INDEX[id].grade === grade);

  /* ---------------- mark distribution helper ---------------- */
  const Q_TYPES = ['MCQ', 'Fill in the blanks', 'True / False', 'Very short answer', 'Short answer', 'Long answer', 'Source based', 'Map work', 'Case based', 'Practical / viva'];
  const PATTERNS = [
    'Fully MCQ', 'Fully theory', 'MCQ + theory', 'MCQ + map/source work',
    'CBSE style (MCQ, short, long, source, map)', 'Objective mix (MCQ, blanks, true/false)',
    'Practical + written', 'Custom',
  ];
  const MARK_TOTALS = [10, 15, 20, 25, 30, 40, 50, 60, 80, 100];
  const DIFFICULTY = ['Easy', 'Mixed (easy, medium, hard)', 'Challenging'];
  const TIMES = ['30 minutes', '40 minutes', '1 hour', '1 hour 30 minutes', '2 hours', '2 hours 30 minutes', '3 hours'];
  const timeFor = (kind, total) => {
    const t = Number(total) || 50;
    if (/end term|half-yearly/i.test(kind || '') || t >= 80) return '3 hours';
    if (t >= 50) return '2 hours';
    if (t >= 40) return '1 hour 30 minutes';
    if (t >= 25) return '1 hour';
    return t >= 15 ? '40 minutes' : '30 minutes';
  };

  /* [section name, question type, marks each, share of the total] */
  const PATTERN_PLANS = {
    'Fully MCQ': [['Section A — MCQ', 'MCQ', 1, 1]],
    'Fully theory': [['Section A — Short answer', 'Short answer', 3, 0.5], ['Section B — Long answer', 'Long answer', 5, 0.5]],
    'MCQ + theory': [['Section A — MCQ', 'MCQ', 1, 0.3], ['Section B — Short answer', 'Short answer', 3, 0.3], ['Section C — Long answer', 'Long answer', 5, 0.4]],
    'MCQ + map/source work': [['Section A — MCQ', 'MCQ', 1, 0.6], ['Section B — Source based', 'Source based', 4, 0.2], ['Section C — Map work', 'Map work', 2, 0.2]],
    'CBSE style (MCQ, short, long, source, map)': [
      ['Section A — MCQ', 'MCQ', 1, 0.2], ['Section B — Very short answer', 'Very short answer', 2, 0.1],
      ['Section C — Short answer', 'Short answer', 3, 0.25], ['Section D — Long answer', 'Long answer', 5, 0.25],
      ['Section E — Source based', 'Source based', 4, 0.1], ['Section F — Map work', 'Map work', 5, 0.1],
    ],
    'Objective mix (MCQ, blanks, true/false)': [['Section A — MCQ', 'MCQ', 1, 0.5], ['Section B — Fill in the blanks', 'Fill in the blanks', 1, 0.25], ['Section C — True / False', 'True / False', 1, 0.25]],
    'Practical + written': [['Section A — Practical / viva', 'Practical / viva', 5, 0.2], ['Section B — MCQ', 'MCQ', 1, 0.3], ['Section C — Short answer', 'Short answer', 3, 0.5]],
  };

  function guessType(name) {
    const n = String(name || '').toLowerCase();
    if (/mcq|multiple/.test(n)) return 'MCQ';
    if (/blank/.test(n)) return 'Fill in the blanks';
    if (/true|false/.test(n)) return 'True / False';
    if (/very short/.test(n)) return 'Very short answer';
    if (/long/.test(n)) return 'Long answer';
    if (/source|passage/.test(n)) return 'Source based';
    if (/map/.test(n)) return 'Map work';
    if (/case/.test(n)) return 'Case based';
    if (/practical|viva/.test(n)) return 'Practical / viva';
    return 'Short answer';
  }

  /* A split that always adds up to the total exactly. */
  function patternSections(total, pattern) {
    total = Number(total) || 50;
    const plan = PATTERN_PLANS[pattern] || PATTERN_PLANS['MCQ + theory'];
    let left = total;
    const out = [];
    plan.forEach(([name, type, per, share], idx) => {
      if (left <= 0) return;
      const last = idx === plan.length - 1;
      let count = last ? Math.floor(left / per) : Math.round((total * share) / per);
      if (count * per > left) count = Math.floor(left / per);
      if (count <= 0) return;
      out.push({ name, type, count, per });
      left -= count * per;
    });
    if (left > 0) {
      const ones = out.find((s) => s.per === 1);
      if (ones) ones.count += left;
      else out.unshift({ name: 'Section A — Very short answer', type: 'Very short answer', count: left, per: 1 });
    }
    return out;
  }

  const sectionMarks = (secs) => secs.reduce((n, s) => n + (Number(s.count) || 0) * (Number(s.per) || 0), 0);

  function sectionsToText(secs, total) {
    const lines = secs.map((s) => `${s.name}: ${s.count} × ${s.per} = ${s.count * s.per} marks`);
    return `${lines.join('\n')}\nTotal: ${total || sectionMarks(secs)} marks`;
  }

  function parseSections(text) {
    const out = [];
    String(text || '').split(/\r?\n/).forEach((line) => {
      const m = line.match(/^(.*?):\s*(\d+)\s*[×x*]\s*(\d+(?:\.\d+)?)/);
      if (m) out.push({ name: m[1].trim(), type: guessType(m[1]), count: Number(m[2]), per: Number(m[3]) });
    });
    return out;
  }

  const suggestMarks = (total, pattern) => sectionsToText(patternSections(total, pattern), Number(total) || 50);

  /* ---------------- data ---------------- */
  let state = { classes: [], lessons: [], assignments: [], meetings: [], events: [], models: [], todos: [], notes: [] };
  const ui = { search: {}, range: {} };

  const TYPES = {
    lessons: {
      label: 'Lesson plan',
      plural: 'Lesson plans',
      icon: '📘',
      dateKey: 'date',
      emptyHint: 'Write down what you are teaching and when, so the week never surprises you.',
      fields: [
        { key: 'topic', label: 'Topic', type: 'text', required: true, placeholder: 'Climates of India — the monsoon' },
        { key: 'classId', label: 'Class', type: 'class' },
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'duration', label: 'Length', type: 'text', placeholder: '45 minutes' },
        { key: 'status', label: 'Status', type: 'select', options: ['Planned', 'In progress', 'Taught', 'Skipped'] },
        { key: 'chapter', label: 'Chapter or source', type: 'text', placeholder: 'Ch 3 · Climates of India (NCERT)' },
        { key: 'objectives', label: 'Learning objectives', type: 'textarea', placeholder: 'By the end of this lesson, students can…' },
        { key: 'activities', label: 'Activities and timing', type: 'textarea', placeholder: 'Warm-up (5 min), teach (15 min), pair work (10 min)…' },
        { key: 'materials', label: 'Materials', type: 'textarea', placeholder: 'Textbook, worksheet, map, lab kit…' },
        { key: 'assessment', label: 'Check for understanding', type: 'textarea', placeholder: 'Exit ticket, oral questions, quick quiz…' },
        { key: 'homework', label: 'Homework / follow-up', type: 'textarea', placeholder: 'Questions to answer, reading for next class…' },
        { key: 'doc', label: 'Full plan text (for the Word / PDF file)', type: 'textarea', placeholder: 'Leave empty to build the file from the fields above.' },
      ],
      defaults: () => ({ date: todayISO(), status: 'Planned' }),
    },
    classes: {
      label: 'Class',
      plural: 'Classes',
      icon: '🏫',
      emptyHint: 'Add the classes you teach — their room, schedule and how many students are in them.',
      fields: [
        { key: 'name', label: 'Class name', type: 'text', required: true, placeholder: 'Grade 7 · Social Science A' },
        { key: 'subject', label: 'Subject', type: 'text', placeholder: 'Social Science' },
        { key: 'grade', label: 'Grade level', type: 'text', placeholder: 'Grade 7' },
        { key: 'room', label: 'Room', type: 'text', placeholder: 'Room 12' },
        { key: 'schedule', label: 'Meets', type: 'text', placeholder: 'Mon, Wed, Fri · 8:00–9:00' },
        { key: 'students', label: 'Students', type: 'number', placeholder: '32' },
        { key: 'color', label: 'Colour', type: 'color' },
        { key: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Anything worth remembering about this group…' },
      ],
      defaults: () => ({ color: PALETTE[state.classes.length % PALETTE.length] }),
    },
    assignments: {
      label: 'Test or assignment',
      plural: 'Tests & assignments',
      icon: '📝',
      dateKey: 'due',
      emptyHint: 'Plan a weekly class test or an end term exam: pick the chapter, the question pattern and the marks.',
      fields: [
        { key: 'title', label: 'Name', type: 'text', required: true, placeholder: 'Unit test 2 — Climates of India' },
        { key: 'kind', label: 'Type', type: 'select', options: ['Assignment', 'Weekly class test', 'Chapter test', 'Unit test', 'Half-yearly exam', 'End term exam', 'Project', 'Practical'] },
        { key: 'subject', label: 'Subject', type: 'select', options: ['Social Science', 'Science', 'Mathematics', 'English', 'Hindi', 'Other'] },
        { key: 'grade', label: 'Grade', type: 'select', options: ['Grade 6', 'Grade 7', 'Grade 8', 'Other'] },
        { key: 'classId', label: 'Class', type: 'class' },
        { key: 'due', label: 'Date', type: 'date' },
        { key: 'totalMarks', label: 'Total marks', type: 'select', options: MARK_TOTALS.map(String), numeric: true },
        { key: 'pattern', label: 'Mark distribution style', type: 'select', options: PATTERNS },
        { key: 'marks', label: 'Mark distribution', type: 'marks' },
        { key: 'difficulty', label: 'Difficulty', type: 'select', options: DIFFICULTY },
        { key: 'timeAllowed', label: 'Time allowed', type: 'select', options: TIMES },
        { key: 'chapterIds', label: 'Chapters (NCERT Social Science)', type: 'chapters' },
        { key: 'topics', label: 'Topics (other subjects, or a focus within the chapters)', type: 'text', placeholder: 'The monsoon; climate regions of India' },
        { key: 'paper', label: 'Question paper', type: 'textarea', placeholder: 'Leave empty to build the paper from the chapters and marks.' },
        { key: 'answerKey', label: 'Answer key', type: 'textarea', placeholder: 'Answers for the teacher. Leave empty if you do not need one.' },
        { key: 'status', label: 'Status', type: 'select', options: ['Draft', 'Assigned', 'Collected', 'Graded'] },
      ],
      defaults: () => ({
        status: 'Assigned', kind: 'Assignment', subject: 'Social Science', grade: 'Grade 6',
        totalMarks: '50', pattern: 'MCQ + theory', marks: suggestMarks(50, 'MCQ + theory'), chapterIds: [],
        difficulty: DIFFICULTY[1], timeAllowed: '2 hours',
      }),
    },
    meetings: {
      label: 'Meeting',
      plural: 'Meetings',
      icon: '👥',
      dateKey: 'date',
      emptyHint: 'Parent conferences, department meetings, one-on-ones — with the agenda in one place.',
      fields: [
        { key: 'title', label: 'Meeting', type: 'text', required: true, placeholder: 'Grade 7 parent conference' },
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'time', label: 'Time', type: 'time' },
        { key: 'people', label: 'With', type: 'text', placeholder: 'Ms. Reyes and two parents' },
        { key: 'location', label: 'Location', type: 'text', placeholder: 'Room 204' },
        { key: 'agenda', label: 'Agenda', type: 'textarea', placeholder: 'Points to cover…' },
        { key: 'notes', label: 'Notes', type: 'textarea', placeholder: 'Decisions, follow-ups…' },
      ],
      defaults: () => ({ date: todayISO() }),
    },
    events: {
      label: 'Event',
      plural: 'Events',
      icon: '🎉',
      dateKey: 'date',
      emptyHint: 'Culmination days, parents’ meetings, field trips, exams — the dates that shape the term.',
      fields: [
        { key: 'title', label: 'Event', type: 'text', required: true, placeholder: 'Culmination Day' },
        { key: 'category', label: 'Category', type: 'select', options: ['Culmination day', 'Parents meeting', 'Field trip', 'Assembly', 'Exam', 'Holiday', 'Other'] },
        { key: 'date', label: 'Date', type: 'date', required: true },
        { key: 'time', label: 'Time', type: 'time' },
        { key: 'location', label: 'Location', type: 'text', placeholder: 'School gym' },
        { key: 'notes', label: 'Notes', type: 'textarea', placeholder: 'What to prepare, who to coordinate with…' },
      ],
      defaults: () => ({ date: todayISO(), category: 'Culmination day' }),
    },
  };

  const PILL = {
    Planned: 'neutral', 'In progress': 'warn', Taught: 'good', Skipped: 'muted',
    Draft: 'muted', Assigned: 'warn', Collected: 'info', Graded: 'good',
  };
  const pillTone = (s) => PILL[s] || 'neutral';

  const NAV = [
    { view: 'today', label: 'Today', icon: '☀️' },
    { view: 'lessons', label: 'Lesson plans', icon: '📘' },
    { view: 'classes', label: 'Classes', icon: '🏫' },
    { view: 'assignments', label: 'Tests & assignments', icon: '📝' },
    { view: 'meetings', label: 'Meetings', icon: '👥' },
    { view: 'events', label: 'Events', icon: '🎉' },
  ];

  const classOf = (id) => state.classes.find((c) => c.id === id) || null;
  const className = (id) => (classOf(id) ? classOf(id).name : '');

  /* ---------------- plan check ---------------- */
  function planChecks(item) {
    const has = (v, n) => String(v || '').trim().length >= (n || 1);
    return [
      { core: true, label: 'Topic is written', ok: has(item.topic, 4) },
      { core: true, label: 'Date and class are set', ok: has(item.date, 8) && has(item.classId) },
      { core: true, label: 'Learning objectives are written', ok: has(item.objectives, 40) },
      { core: false, label: 'Objectives use action verbs (explain, compare, locate…)', ok: /explain|describe|identify|compare|locate|list|draw|label|analys|analyz|discuss|apply|outline|justify/i.test(item.objectives || '') },
      { core: true, label: 'Activities have a time plan', ok: /\d+\s*(min|minutes)/i.test(item.activities || '') },
      { core: true, label: 'Materials are listed', ok: has(item.materials, 10) },
      { core: true, label: 'A check for understanding is written', ok: has(item.assessment, 15) },
      { core: false, label: 'Homework or follow-up is set', ok: has(item.homework, 5) },
      { core: false, label: 'Chapter or source is named', ok: has(item.chapter, 3) },
    ];
  }

  const isPlanReady = (item) => planChecks(item).every((c) => !c.core || c.ok);

  function planCheckHTML(item) {
    const checks = planChecks(item);
    const done = checks.filter((c) => c.ok).length;
    const ready = checks.every((c) => !c.core || c.ok);
    return `<div class="check-head">
        <h4>Plan check</h4>
        <span class="plan-score ${ready ? 'ready' : ''}">${ready ? 'Ready to teach' : 'Needs work'} · ${done} of ${checks.length}</span>
      </div>
      <ul class="check-list">${checks.map((c) => `<li>
        <span class="mark ${c.ok ? 'ok' : 'no'}" aria-hidden="true">${c.ok ? '✓' : '○'}</span>
        <span>${esc(c.label)}</span>
      </li>`).join('')}</ul>
      ${ready ? '' : '<p class="hint">Open items are suggestions. You can save the plan any time.</p>'}`;
  }

  /* ---------------- draft writer ---------------- */
  function modelHeadings(text) {
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const heads = [];
    lines.forEach((l) => {
      const clean = l.replace(/^#+\s*/, '').replace(/[:\-–—]+$/, '').trim();
      const short = clean.length <= 60 && clean.split(/\s+/).length <= 8;
      const looks = /^(learning|objectives?|outcomes?|aims?|warm|introduction|starter|main|activity|activities|teaching|assessment|evaluation|homework|assignment|closure|conclusion|materials|resources|reflection|differentiation|recap|summary)/i.test(clean);
      if (short && looks && !heads.includes(clean)) heads.push(clean);
    });
    return heads.slice(0, 7);
  }

  function defaultFlow(mins, topic) {
    const warm = Math.max(3, Math.round(mins * 0.1));
    const teach = Math.max(8, Math.round(mins * 0.3));
    const pair = Math.max(5, Math.round(mins * 0.25));
    const share = Math.max(3, Math.round(mins * 0.15));
    const wrap = Math.max(2, mins - warm - teach - pair - share);
    return [
      `Warm-up (${warm} min): ask two questions about “${topic}” and note what students already know.`,
      `Teach (${teach} min): explain the key idea from the textbook, with one example and one map or picture.`,
      `Pair work (${pair} min): students answer three questions together and write short points in their notebook.`,
      `Share (${share} min): three pairs read one point aloud; correct misconceptions on the board.`,
      `Wrap-up (${wrap} min): sum up in three sentences and set the exit ticket.`,
    ].join('\n');
  }

  function modelFlow(mins, headings, topic) {
    const each = Math.max(3, Math.floor(mins / headings.length));
    let left = mins;
    return headings.map((h, i) => {
      const t = i === headings.length - 1 ? Math.max(2, left) : Math.min(each, Math.max(2, left));
      left -= t;
      return `${h} (${t} min): use the textbook section on “${topic}” — one short explanation, then students work in pairs.`;
    }).join('\n');
  }

  function draftLesson(o) {
    const ch = o.chapterId ? CHAPTER_INDEX[o.chapterId] : null;
    const topic = String(o.topic || '').trim() || (ch ? ch.title : 'New topic');
    const mins = Number(o.length) || 45;
    const model = state.models.find((m) => m.id === o.modelId) || null;
    const headings = model ? (model.headings && model.headings.length ? model.headings : modelHeadings(model.text)) : [];
    const source = ch ? `Ch ${ch.no} · ${ch.title} (NCERT Social Science, ${ch.grade})` : '';

    const objectives = [
      `By the end of this lesson, students will be able to:`,
      `• explain the main idea of “${topic}” in their own words;`,
      `• identify and use 4–5 key terms from the ${ch ? 'chapter' : 'topic'};`,
      `• connect “${topic}” to one example from their own life or surroundings;`,
      `• answer one source-based or map-based question on the topic.`,
    ].join('\n');

    const activities = (headings.length >= 2 ? modelFlow(mins, headings, topic) : defaultFlow(mins, topic))
      + `\n\nTotal planned time: ${mins} minutes.`;

    const materials = [
      ch ? `• NCERT textbook — Ch ${ch.no}: ${ch.title} (${ch.url})` : '• Textbook and notes',
      '• Board and markers',
      '• Worksheet with three check questions',
      '• Notebooks, and an atlas or outline map if the topic needs one',
    ].join('\n');

    const assessment = [
      '• Quick oral check after each step — ask three students to explain in one sentence.',
      '• Exit ticket: two short questions and one MCQ, collected at the door.',
      '• Note the students who need extra help before the next class.',
    ].join('\n');

    return {
      topic,
      classId: o.classId || '',
      date: todayISO(),
      duration: `${mins} minutes`,
      status: 'Planned',
      chapter: source,
      objectives,
      activities,
      materials,
      assessment,
      homework: 'Read the chapter section again and write five points in your notebook. Answer questions 1 and 2 at the end of the chapter.',
      model: model ? model.name : '',
    };
  }

  /* ---------------- storage ---------------- */
  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      Object.keys(state).forEach((k) => {
        if (Array.isArray(data[k])) state[k] = data[k];
      });
    } catch (err) {
      console.warn('Could not read saved data.', err);
    }
  }

  function persist() {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch (err) {
      console.warn('Could not save.', err);
      alert('This browser would not save your changes. Export a backup to be safe.');
    }
  }

  /* ---------------- date bits ---------------- */
  function dateChip(iso) {
    if (!iso) return '<div class="date-chip none"><span>no</span><strong>date</strong></div>';
    const d = dateOf(iso);
    const isToday = iso === todayISO();
    return `<div class="date-chip${isToday ? ' today' : ''}">
      <span>${esc(d.toLocaleDateString(undefined, { month: 'short' }))}</span>
      <strong>${d.getDate()}</strong>
    </div>`;
  }

  const mondayOf = (iso) => { const d = dateOf(iso); return addDays(iso, -((d.getDay() + 6) % 7)); };


  /* ---------------- model plans and papers ---------------- */
  const modelKind = (m) => (m && m.kind === 'paper' ? 'paper' : 'plan');
  const modelsOf = (kind) => state.models.filter((m) => modelKind(m) === kind);
  const MODEL_LIMIT = 6000;
  const modelExcerpt = (m) => String((m && m.text) || '').trim().slice(0, MODEL_LIMIT);

  /* ---------------- libraries, loaded only when needed ---------------- */
  const LIBS = {
    mammoth: 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js',
    pdfjs: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
    pdfWorker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
    docx: 'https://cdn.jsdelivr.net/npm/docx@9.16.2/dist/index.iife.js',
    jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js',
    pdflib: 'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
    fontkit: 'https://cdn.jsdelivr.net/npm/@pdf-lib/fontkit@1.1.1/dist/fontkit.umd.min.js',
  };
  const loaded = {};
  function loadScript(url) {
    if (!loaded[url]) {
      loaded[url] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.onload = () => resolve();
        s.onerror = () => { delete loaded[url]; reject(new Error('Could not load a helper file. Check the internet connection.')); };
        document.head.appendChild(s);
      });
    }
    return loaded[url];
  }

  const readAs = (file, how) => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(new Error('The file could not be read.'));
    if (how === 'text') r.readAsText(file); else r.readAsArrayBuffer(file);
  });

  async function pdfText(buf) {
    await loadScript(LIBS.pdfjs);
    const lib = window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
    const pdf = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
    const lines = [];
    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      let line = '';
      let lastY = null;
      tc.items.forEach((it) => {
        const y = it.transform ? it.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2 && line.trim()) { lines.push(line); line = ''; }
        line += it.str;
        lastY = y;
        if (it.hasEOL) { if (line.trim()) lines.push(line); line = ''; lastY = null; }
      });
      if (line.trim()) lines.push(line);
      lines.push('');
    }
    return lines.map((l) => l.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /* Text from a .txt, .md, .docx or .pdf file. */
  async function fileToText(file) {
    const name = (file.name || '').toLowerCase();
    if (name.endsWith('.docx')) {
      await loadScript(LIBS.mammoth);
      const res = await window.mammoth.extractRawText({ arrayBuffer: await readAs(file, 'buffer') });
      return String(res.value || '').replace(/\n{3,}/g, '\n\n').trim();
    }
    if (name.endsWith('.pdf')) return pdfText(await readAs(file, 'buffer'));
    if (name.endsWith('.doc')) throw new Error('Old .doc files cannot be read here. In Word, use File > Save As > Word Document (.docx), or save it as a PDF, and upload that.');
    return String(await readAs(file, 'text')).trim();
  }
