'use strict';

  /* ---------------- form ---------------- */
  let formType = null;
  let formId = null;
  let formExtra = null; /* parts of a new draft that are not form fields (the filled school form) */
  const modal = $('#modal');
  const form = $('#form');
  const fieldsHost = $('#fields');
  const checkHost = $('#checkHost');

  function chapterBoxHTML(grade, selected) {
    const ids = selected || [];
    if (!NCERT_PARTS[grade]) {
      return '<p class="hint">The chapter list is ready for Social Science in Grades 6, 7 and 8. Pick one of those grades to see its chapters.</p>';
    }
    return NCERT_PARTS[grade].map((part) => `<div class="chapter-group">
      <p class="chapter-book">
        <span>${esc(part.part)}</span>
        <a class="chapter-link" href="${esc(chapterBookLink(part.code, part.titles.length))}" target="_blank" rel="noopener">Open book ↗</a>
      </p>
      ${part.titles.map((t, i) => {
        const id = `${part.code}-${pad(i + 1)}`;
        const checked = ids.includes(id) ? ' checked' : '';
        return `<div class="chapter">
          <label for="ch_${esc(id)}">
            <input id="ch_${esc(id)}" type="checkbox" value="${esc(id)}" data-chapter${checked}>
            <span class="no">${part.start + i}</span>
            <span>${esc(t)}</span>
          </label>
          <a class="chapter-link" href="${esc(chapterPdf(part.code, i + 1))}" target="_blank" rel="noopener" title="Open this chapter on NCERT">PDF ↗</a>
        </div>`;
      }).join('')}
    </div>`).join('');
  }

  function fieldHTML(f, value, data) {
    const id = `fld_${f.key}`;
    const val = value == null ? '' : value;
    const wide = f.type === 'textarea' || f.type === 'chapters' || f.type === 'marks';
    const req = f.required ? ' required' : '';
    const label = `<label class="lbl" for="${id}">${esc(f.label)}${f.required ? ' <em>*</em>' : ''}</label>`;
    let control = '';

    if (f.type === 'textarea') {
      control = `<textarea id="${id}" name="${f.key}" rows="3" placeholder="${esc(f.placeholder || '')}"${req}>${esc(val)}</textarea>`;
    } else if (f.type === 'select') {
      control = `<select id="${id}" name="${f.key}"${req}${f.numeric ? ' data-marks-total' : ''}>${f.options
        .map((o) => `<option value="${esc(o)}"${String(val) === String(o) ? ' selected' : ''}>${esc(o)}</option>`)
        .join('')}</select>`;
    } else if (f.type === 'color') {
      control = `<select id="${id}" name="${f.key}">${PALETTE
        .map((c) => `<option value="${c}"${String(val) === c ? ' selected' : ''}>${esc(cap(c))}</option>`)
        .join('')}</select>`;
    } else if (f.type === 'class') {
      const opts = state.classes
        .map((c) => `<option value="${esc(c.id)}"${c.id === val ? ' selected' : ''}>${esc(c.name)}</option>`)
        .join('');
      control = `<select id="${id}" name="${f.key}">
        <option value=""${val ? '' : ' selected'}>No class / general</option>${opts}
      </select>`;
    } else if (f.type === 'marks') {
      control = `<div class="marks-row">
        <textarea id="${id}" name="${f.key}" rows="4" placeholder="Section A — MCQ: 10 × 1 = 10 marks&#10;Section B — Short answer: 4 × 3 = 12 marks">${esc(val)}</textarea>
        <button class="btn ghost" type="button" data-suggest>Suggest the split</button>
      </div>
      <p class="hint">Edit any number. Use a new line for each section.</p>`;
    } else if (f.type === 'chapters') {
      control = `<p class="hint">Ticked chapters are saved with the test. Each link opens the chapter on the NCERT site.</p>
      <div class="chapter-box" data-chapter-box>${chapterBoxHTML((data && data.grade) || 'Grade 6', val)}</div>`;
    } else {
      const kind = f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text';
      control = `<input id="${id}" name="${f.key}" type="${kind}" value="${esc(val)}" placeholder="${esc(f.placeholder || '')}"${req}${kind === 'number' ? ' min="0" step="1"' : ''}>`;
    }

    if (f.type === 'chapters') {
      return `<div class="field wide" data-grade-field>
        <span class="lbl">${esc(f.label)}</span>
        ${control}
      </div>`;
    }
    return `<div class="field${wide ? ' wide' : ''}">
      ${label}
      ${control}
    </div>`;
  }

  function readForm() {
    const cfg = TYPES[formType] || { fields: [] };
    const fd = new FormData(form);
    const rec = { id: formId || uid() };
    cfg.fields.forEach((f) => {
      if (f.type === 'chapters') {
        const ids = Array.from(fieldsHost.querySelectorAll('[data-chapter]:checked')).map((c) => c.value);
        rec.chapterIds = ids;
        rec.chapters = ids.map(chapterLabel).filter(Boolean).join(', ');
        return;
      }
      let v = fd.get(f.key);
      if (typeof v === 'string') v = v.trim();
      if (v == null) v = '';
      if (f.numeric || f.type === 'number') v = v === '' ? '' : Number(v);
      rec[f.key] = v;
    });
    return rec;
  }

  function paintCheck() {
    if (!formType || formType !== 'lessons') {
      checkHost.hidden = true;
      $('#checkList').innerHTML = '';
      return;
    }
    checkHost.hidden = false;
    $('#checkList').innerHTML = planCheckHTML(readForm());
  }

  function resetReview() {
    const box = $('#aiReview');
    box.hidden = true;
    box.innerHTML = '';
  }

  function showReview(html) {
    const box = $('#aiReview');
    box.hidden = false;
    box.innerHTML = html;
  }

  function openForm(type, id, draft) {
    const cfg = TYPES[type];
    const item = id ? state[type].find((x) => x.id === id) : null;
    formType = type;
    formId = item ? item.id : null;
    formExtra = !item && draft && draft.fill ? { fill: draft.fill } : null;
    $('#modalTitle').textContent = item ? `Edit ${cfg.label.toLowerCase()}` : `New ${cfg.label.toLowerCase()}`;
    const data = item
      ? Object.assign({}, item)
      : Object.assign({}, cfg.defaults ? cfg.defaults() : {}, draft || {});
    if (data.chapterIds && typeof data.chapterIds === 'string') data.chapterIds = [];
    fieldsHost.innerHTML = cfg.fields.map((f) => fieldHTML(f, data[f.key], data)).join('');
    $('#deleteBtn').hidden = !item;
    $('#saveDocBtn').hidden = !(type === 'lessons' || type === 'assignments');
    resetReview();
    modal.showModal();
    paintCheck();
    syncMarksTotal(draft ? draft.pattern : undefined);
    const first = fieldsHost.querySelector('input, textarea, select');
    if (first) first.focus();
  }

  function closeForm() {
    modal.close();
    formType = null;
    formId = null;
    formExtra = null;
    checkHost.hidden = true;
  }

  /* keep the mark total in step with the suggested header, only before edits */
  function syncMarksTotal() {
    if (formType !== 'assignments') return;
    const ta = fieldsHost.querySelector('[name="marks"]');
    if (ta && !ta.value.trim()) ta.value = suggestMarks(fieldsHost.querySelector('[name="totalMarks"]').value, fieldsHost.querySelector('[name="pattern"]').value);
  }

  function saveForm() {
    if (!formType) return null;
    const rec = readForm();
    if (formExtra) Object.assign(rec, formExtra);
    if (formId) {
      const i = state[formType].findIndex((x) => x.id === formId);
      if (i > -1) state[formType][i] = Object.assign({}, state[formType][i], rec);
    } else {
      state[formType].push(rec);
    }
    persist();
    return { type: formType, id: rec.id };
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!saveForm()) return;
    closeForm();
    render();
  });

  $('#saveDocBtn').addEventListener('click', () => {
    if (!form.reportValidity()) return;
    const saved = saveForm();
    if (!saved) return;
    closeForm();
    render();
    openDoc(saved.type, saved.id);
  });

  /* ---------------- AI: check a plan, fill the gaps ---------------- */
  const PLAN_PARTS = [
    ['objectives', 'Learning objectives'],
    ['activities', 'Lesson flow'],
    ['materials', 'Materials'],
    ['assessment', 'Check for understanding'],
    ['homework', 'Homework'],
  ];

  function planAsText(p) {
    return [
      `Topic: ${p.topic || '—'}`,
      `Class: ${className(p.classId) || '—'}`,
      `Length: ${p.duration || '—'}`,
      `Chapter: ${p.chapter || '—'}`,
      ...PLAN_PARTS.map(([k, label]) => `${label}:\n${(p[k] || '').trim() || '(empty)'}`),
    ].join('\n\n');
  }

  function needKey() {
    showReview('<p class="hint">Add your Claude API key in <button class="link-btn" type="button" data-act="ai-settings">AI settings</button> first. The checklist above still works without it.</p>');
  }

  async function withBusy(btn, label, job) {
    const old = btn.textContent;
    btn.disabled = true;
    btn.textContent = label;
    try { return await job(); } finally { btn.disabled = false; btn.textContent = old; }
  }

  $('#aiReviewBtn').addEventListener('click', async () => {
    if (!aiReady()) { needKey(); return; }
    const plan = readForm();
    const prompt = `You are a senior teacher and mentor in an Indian school (NCERT, CBSE). Review this lesson plan for a colleague. Be kind, specific and short.

${planAsText(plan)}

Write plain text, no markdown symbols like ** or #, in exactly this shape:
Overall: one sentence.
What works:
- two or three points
What to improve:
- three to five concrete changes, each one line, naming the section
Timing: say whether the minutes add up to the lesson length.`;
    showReview('<p class="hint">The AI is reading the plan…</p>');
    await withBusy($('#aiReviewBtn'), 'Checking…', async () => {
      try {
        const text = await askAI(prompt, (note) => showReview(`<p class="hint">${esc(note)}</p>`));
        showReview(`<h4>AI review</h4><div class="ai-review-text">${esc(text)}</div>`);
      } catch (err) {
        showReview(`<p class="hint">The AI could not check the plan right now. (${esc(err.message)})</p>`);
      }
    });
  });

  $('#aiFillBtn').addEventListener('click', async () => {
    if (!aiReady()) { needKey(); return; }
    const plan = readForm();
    const empty = PLAN_PARTS.filter(([k]) => String(plan[k] || '').trim().length < 10);
    if (!empty.length) {
      showReview('<p class="hint">Every part of the plan already has text. Use “Ask AI to check this plan” for suggestions.</p>');
      return;
    }
    const mins = parseInt(plan.duration, 10) || 45;
    const prompt = `You are an experienced Indian school teacher (NCERT). Here is a lesson plan with some parts empty:

${planAsText(plan)}

Write only the empty parts, so they fit the parts already written. Use exactly these headings, each on its own line ending with a colon:
${empty.map(([, label]) => `${label}:`).join('\n')}

Rules: plain text, no markdown symbols. Objectives start with action verbs. A lesson flow lists steps with minutes in brackets that add up to ${mins}. No preamble.`;
    showReview('<p class="hint">The AI is writing the empty parts…</p>');
    await withBusy($('#aiFillBtn'), 'Writing…', async () => {
      try {
        const text = await askAI(prompt, (note) => showReview(`<p class="hint">${esc(note)}</p>`));
        const got = lessonFieldsFromText(text);
        const filled = [];
        empty.forEach(([k, label]) => {
          const el = fieldsHost.querySelector(`[name="${k}"]`);
          if (el && got[k]) { el.value = got[k]; filled.push(label); }
        });
        paintCheck();
        showReview(filled.length
          ? `<p class="hint">Filled: ${esc(filled.join(', '))}. Read them through and change anything before you save.</p>`
          : '<p class="hint">The AI answer did not match the plan parts. Try again.</p>');
      } catch (err) {
        showReview(`<p class="hint">The AI could not fill the plan right now. (${esc(err.message)})</p>`);
      }
    });
  });

  $('#deleteBtn').addEventListener('click', () => {
    if (!formType || !formId) return;
    const cfg = TYPES[formType];
    if (!confirm(`Delete this ${cfg.label.toLowerCase()}? This cannot be undone.`)) return;
    state[formType] = state[formType].filter((x) => x.id !== formId);
    persist();
    closeForm();
    render();
  });

  $('#closeModal').addEventListener('click', closeForm);
  $('#cancelBtn').addEventListener('click', closeForm);

  fieldsHost.addEventListener('input', (e) => {
    if (e.target.matches('[name="marks"]')) e.target.dataset.edited = '1';
    paintCheck();
  });

  fieldsHost.addEventListener('change', (e) => {
    if (e.target.matches('[name="grade"]')) {
      const box = fieldsHost.querySelector('[data-chapter-box]');
      if (box) {
        const checked = Array.from(box.querySelectorAll('[data-chapter]:checked')).map((c) => c.value);
        box.innerHTML = chapterBoxHTML(e.target.value, checked);
      }
    }
    if (e.target.matches('[name="pattern"], [name="totalMarks"]')) {
      const ta = fieldsHost.querySelector('[name="marks"]');
      if (ta && (!ta.dataset.edited || !ta.value.trim())) {
        ta.value = suggestMarks(fieldsHost.querySelector('[name="totalMarks"]').value, fieldsHost.querySelector('[name="pattern"]').value);
      }
    }
    paintCheck();
  });

  fieldsHost.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-suggest]');
    if (!btn) return;
    e.preventDefault();
    const ta = fieldsHost.querySelector('[name="marks"]');
    if (ta) {
      ta.value = suggestMarks(fieldsHost.querySelector('[name="totalMarks"]').value, fieldsHost.querySelector('[name="pattern"]').value);
      ta.dataset.edited = '1';
    }
  });

  /* ---------------- plan builder ---------------- */
  const planModal = $('#planModal');
  const planForm = $('#planForm');

  function paintChapterSelect() {
    const grade = $('#planGrade').value;
    const select = $('#planChapter');
    select.innerHTML = `<option value="">No chapter — free topic</option>` +
      chaptersOfGrade(grade).map((id) => {
        const c = CHAPTER_INDEX[id];
        return `<option value="${esc(id)}">Ch ${c.no} · ${esc(c.title)}</option>`;
      }).join('');
    const match = state.classes.find((c) => c.grade === grade);
    if (match) $('#planClass').value = match.id;
  }

  function openPlanBuilder() {
    $('#planGrade').innerHTML = GRADES.map((g) => `<option value="${g}"${g === (state.classes[0] && state.classes[0].grade) ? ' selected' : ''}>${g}</option>`).join('');
    $('#planClass').innerHTML = `<option value="">No class / general</option>` + state.classes
      .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    const plans = modelsOf('plan');
    $('#planModel').innerHTML = `<option value="">Standard outline</option>` + plans
      .map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
    if (plans.length) $('#planModel').value = plans[plans.length - 1].id;
    paintFillOption();
    paintChapterSelect();
    paintAIHints();
    $('#planStatus').textContent = '';
    planModal.showModal();
    $('#planTopic').focus();
  }

  $('#planGrade').addEventListener('change', paintChapterSelect);

  /* A model with its original Word/PDF file can be filled in its own format. */
  function paintFillOption() {
    const m = state.models.find((x) => x.id === $('#planModel').value);
    const can = hasTemplateFile(m);
    $('#planFillRow').hidden = !can;
    if (can) {
      $('#planFill').checked = true;
      $('#planFillHint').textContent = `The AI writes straight into the cells of “${m.file.name}”. You get the same ${m.file.kind === 'pdf' ? 'PDF' : 'Word file'} back, filled in.`;
    }
  }
  $('#planModel').addEventListener('change', paintFillOption);

  $('#planChapter').addEventListener('change', (e) => {
    const c = CHAPTER_INDEX[e.target.value];
    const topic = $('#planTopic');
    if (c && !topic.value.trim()) topic.value = c.title;
  });

  planForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const opts = {
      grade: $('#planGrade').value,
      classId: $('#planClass').value,
      chapterId: $('#planChapter').value,
      topic: $('#planTopic').value,
      length: $('#planLength').value,
      modelId: $('#planModel').value,
      notes: $('#planNotes').value.trim(),
    };
    const submit = planForm.querySelector('button[type="submit"]');
    const status = $('#planStatus');
    const useAI = $('#planAI').checked && aiReady();
    let draft = draftLesson(opts);
    const fillModel = state.models.find((m) => m.id === opts.modelId);
    const useFill = useAI && hasTemplateFile(fillModel) && $('#planFill').checked;

    if (useFill) {
      submit.disabled = true;
      submit.textContent = 'Filling your form…';
      status.textContent = 'The AI is filling in your school’s form. This can take up to a minute.';
      try {
        const res = await aiFillTemplate(opts, fillModel, (note) => { status.textContent = note; });
        const fields = lessonFieldsFromText(res.text);
        Object.keys(fields).forEach((k) => { if (!fields[k]) delete fields[k]; });
        draft = Object.assign({}, draft, fields, { doc: res.text, fill: res.fill });
        submit.disabled = false;
        submit.textContent = 'Write the draft';
        status.textContent = '';
        planModal.close();
        openForm('lessons', null, draft);
        openFillDialog(res.fill, draft.topic, (fill) => {
          /* the lesson is not saved yet: keep the edits for when it is */
          if (formExtra) formExtra.fill = JSON.parse(JSON.stringify(fill));
        });
        return;
      } catch (err) {
        alert(`Your school form could not be filled.\n\n${err.message}\n\nI will write the plan in the usual way instead.`);
      }
    }

    if (useAI) {
      submit.disabled = true;
      submit.textContent = 'Writing…';
      status.textContent = 'The AI is writing your lesson plan. This can take a few seconds.';
      try {
        draft = await aiLessonDraft(opts, (note) => { status.textContent = note; });
      } catch (err) {
        alert(`The AI is busy right now and could not write the plan.\n\nI made a template draft instead. You can edit it, or try AI again in a few minutes.\n\n(${err.message})`);
      }
      submit.disabled = false;
      submit.textContent = 'Write the draft';
      status.textContent = '';
    }

    planModal.close();
    openForm('lessons', null, draft);
  });

  /* ---------------- model plans and papers ---------------- */
  const modelModal = $('#modelModal');
  let pickedModelFile = null;

  function paintModelKind() {
    const kind = $('#modelKind').value;
    $('#modelModalTitle').textContent = kind === 'paper' ? 'Upload a model question paper' : 'Upload a model lesson plan';
    $('#modelName').placeholder = kind === 'paper' ? 'Our school unit test format' : 'My school lesson plan format';
  }

  function openModelModal(kind) {
    $('#modelForm').reset();
    $('#modelKind').value = kind === 'paper' ? 'paper' : 'plan';
    $('#modelFileNote').textContent = 'Word (.docx), PDF and text files work. The text is read in this browser.';
    pickedModelFile = null;
    paintModelKind();
    modelModal.showModal();
    $('#modelName').focus();
  }

  $('#modelKind').addEventListener('change', paintModelKind);

  $('#modelFile').addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const note = $('#modelFileNote');
    note.textContent = `Reading “${file.name}”…`;
    pickedModelFile = null;
    try {
      const text = await fileToText(file);
      if (!text) throw new Error('No text was found in this file. If it is a scanned PDF, type or paste the plan below.');
      $('#modelText').value = text;
      if (!$('#modelName').value.trim()) $('#modelName').value = file.name.replace(/\.[^.]+$/, '');
      pickedModelFile = templateKind(file.name) ? file : null;
      note.textContent = `Read ${text.split(/\s+/).length} words from “${file.name}”.`
        + (pickedModelFile && $('#modelKind').value === 'plan'
          ? ' The file itself is kept too, so the AI can fill it in this exact format.'
          : ' Check the text below, then save.');
    } catch (err) {
      note.textContent = err.message;
    }
  });

  $('#modelForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = $('#modelName').value.trim();
    const text = $('#modelText').value.trim();
    const kind = $('#modelKind').value === 'paper' ? 'paper' : 'plan';
    if (!name) return;
    if (!text) {
      alert('Choose a file or paste the text of the model first.');
      return;
    }
    const model = { id: uid(), name, kind, text, headings: kind === 'plan' ? modelHeadings(text) : [] };
    if (kind === 'plan' && pickedModelFile) {
      try {
        await keepTemplateFile(model, pickedModelFile);
      } catch (err) {
        alert(`The model text is saved, but the file itself could not be kept in this browser, so it cannot be filled in its own format.\n\n(${err.message})`);
      }
    }
    state.models.push(model);
    persist();
    modelModal.close();
    render();
  });

  /* ---------------- AI settings ---------------- */
  const AI_KEY = 'lessonLedger.claude';
  const DEFAULT_MODEL = 'claude-sonnet-5-5';
  const aiCfg = { key: '', model: DEFAULT_MODEL };

  function loadAI() {
    try {
      const raw = localStorage.getItem(AI_KEY);
      if (raw) Object.assign(aiCfg, JSON.parse(raw));
      if (!/^claude-/.test(aiCfg.model || '')) aiCfg.model = DEFAULT_MODEL;
    } catch (err) {
      console.warn('Could not read AI settings.', err);
    }
  }

  function saveAI() {
    try {
      localStorage.setItem(AI_KEY, JSON.stringify(aiCfg));
    } catch (err) {
      console.warn('Could not save AI settings.', err);
    }
  }

  const aiReady = () => Boolean(String(aiCfg.key || '').trim());

  const AI_BACKUP_MODELS = ['claude-haiku-5-5'];
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const BUSY_CODES = [408, 429, 500, 502, 503, 504, 529];
  const AI_TIMEOUT = 120000;

  /* Claude, called straight from the browser with the teacher's own key. */
  async function callAI(model, prompt) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), AI_TIMEOUT);
    let res;
    try {
      res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: ctrl.signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': String(aiCfg.key).trim(),
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: 8000,
          messages: [{ role: 'user', content: prompt }],
        }),
      });
    } catch (err) {
      clearTimeout(timer);
      const netErr = new Error(err.name === 'AbortError'
        ? 'The AI took more than 2 minutes to answer.'
        : 'The browser could not reach the AI service. Check the internet connection.');
      netErr.busy = true;
      throw netErr;
    }
    clearTimeout(timer);
    if (!res.ok) {
      let msg = `The AI service answered ${res.status}.`;
      try {
        const j = await res.json();
        if (j && j.error && j.error.message) msg = j.error.message;
      } catch (err) { /* keep the first message */ }
      if (res.status === 401) msg = 'The Claude API key is not right. Check it in AI settings.';
      if (res.status === 400 && /credit|billing/i.test(msg)) msg = 'Your Claude API account has no credit left. Add credit at console.anthropic.com.';
      const e = new Error(msg);
      e.status = res.status;
      e.busy = BUSY_CODES.includes(res.status);
      throw e;
    }
    const data = await res.json();
    const text = (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    if (!text) {
      const e = new Error('The AI service sent an empty answer. Try again.');
      e.busy = true;
      throw e;
    }
    return text;
  }

  /* Try again when the service is busy, then try a backup model. */
  async function askAI(prompt, onNote) {
    const primary = String(aiCfg.model || DEFAULT_MODEL).trim();
    const models = [primary].concat(AI_BACKUP_MODELS.filter((m) => m !== primary));
    let lastErr = null;
    for (const model of models) {
      /* A wrong model name answers 404: move on to the next model. */
      for (let attempt = 0; attempt < 3; attempt += 1) {
        try {
          return await callAI(model, prompt);
        } catch (err) {
          lastErr = err;
          if (!err.busy) {
            if (err.status === 404) break;
            throw err;
          }
          if (attempt < 2) {
            if (onNote) onNote(`The AI is busy. Waiting and trying again (${attempt + 2} of 3)…`);
            await sleep(2000 * (attempt + 1));
          }
        }
      }
      if (onNote && model !== models[models.length - 1]) onNote('The AI is still busy. Trying another AI model…');
    }
    throw lastErr || new Error('The AI could not answer.');
  }

  function aiStatusText() {
    return aiReady()
      ? `AI is on with the ${esc(aiCfg.model || DEFAULT_MODEL)} model.`
      : 'AI is off. Add your Claude API key to write drafts with AI. Without a key, the planner writes the draft from a template.';
  }

  function openAISettings() {
    $('#aiKey').value = aiCfg.key || '';
    $('#aiModel').value = aiCfg.model || DEFAULT_MODEL;
    $('#aiStatus').innerHTML = aiStatusText();
    $('#aiModal').showModal();
    $('#aiKey').focus();
  }

  $('#aiForm').addEventListener('submit', (e) => {
    e.preventDefault();
    aiCfg.key = $('#aiKey').value.trim();
    aiCfg.model = $('#aiModel').value.trim() || DEFAULT_MODEL;
    saveAI();
    $('#aiModal').close();
    render();
  });

  $('#aiClear').addEventListener('click', () => {
    aiCfg.key = '';
    saveAI();
    $('#aiKey').value = '';
    $('#aiStatus').innerHTML = aiStatusText();
  });

  $('#aiBtn').addEventListener('click', openAISettings);

  function paintAIHints() {
    const hint = $('#planAIHint');
    if (hint) hint.textContent = aiReady()
      ? 'AI will write the plan in your model format.'
      : 'Add an AI key first (AI settings in the sidebar), or untick this box to use the template draft.';
    if (!aiReady()) {
      const box = $('#planAI');
      if (box) box.checked = false;
    }
    const phint = $('#paperAIHint');
    if (phint) phint.textContent = aiReady()
      ? 'AI will write questions from the chosen NCERT chapters and marks.'
      : 'Add an AI key first (AI settings), or untick this box to make an empty paper layout to fill in.';
    if (!aiReady()) {
      const pbox = $('#paperAI');
      if (pbox) pbox.checked = false;
    }
  }

