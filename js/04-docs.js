'use strict';

  /* ---------------- section parsing ---------------- */
  function splitSections(text) {
    const out = [];
    let cur = { head: '', body: [] };
    const headWords = /objective|outcome|aim|vocab|flow|activity|activities|material|resource|assess|check|evaluat|homework|assignment|warm|introduction|starter|closure|conclusion|differentiat|reflection|instruction|note|time|recap|summary|title|class|subject|marks|section/i;
    String(text || '').split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      const clean = t.replace(/^#+\s*/, '');
      const isHead = clean.length > 2 && clean.length <= 70 && (clean.endsWith(':') || headWords.test(clean)) && !/[.!?]$/.test(clean) && clean.split(/\s+/).length <= 9;
      if (isHead) {
        if (cur.head || cur.body.join('').trim()) out.push(cur);
        cur = { head: clean.replace(/:$/, ''), body: [] };
      } else if (t) {
        cur.body.push(clean);
      }
    });
    if (cur.head || cur.body.join('').trim()) out.push(cur);
    return out;
  }

  function lessonFieldsFromText(text) {
    const sections = splitSections(text);
    const pick = (...keys) => {
      const s = sections.find((sec) => keys.some((k) => (sec.head || '').toLowerCase().includes(k)));
      return s ? s.body.join('\n').trim() : '';
    };
    return {
      objectives: pick('objective', 'outcome', 'aim'),
      activities: pick('flow', 'activity', 'activities', 'main', 'warm', 'step', 'introduction'),
      materials: pick('material', 'resource'),
      assessment: pick('check', 'assess', 'evaluat', 'question'),
      homework: pick('homework', 'assignment', 'follow'),
    };
  }

  /* ---------------- AI drafts ---------------- */
  async function aiLessonDraft(o, onNote) {
    const ch = o.chapterId ? CHAPTER_INDEX[o.chapterId] : null;
    const model = state.models.find((m) => m.id === o.modelId) || null;
    const headings = model ? (model.headings && model.headings.length ? model.headings : modelHeadings(model.text)) : [];
    const topic = String(o.topic || '').trim() || (ch ? ch.title : 'the topic');
    const solid = draftLesson(o);

    const prompt = `You are an experienced Indian school teacher. Write one complete lesson plan in clear, simple English.

Grade: ${o.grade}
Subject: Social Science
${ch ? `NCERT chapter: Chapter ${ch.no} — ${ch.title}` : ''}
Topic: ${topic}
Lesson length: ${o.length} minutes

Use exactly these section headings, each on its own line ending with a colon, in this order:
${(headings.length ? headings : ['Learning objectives', 'Lesson flow', 'Materials', 'Check for understanding', 'Homework']).map((h) => `${h}:`).join('\n')}

Rules:
- The lesson flow must list steps with minutes in brackets, and the minutes must add up to ${o.length}.
- Learning objectives start with action verbs (explain, identify, compare, locate, analyse).
- Include 2-3 questions the teacher can ask and one exit-ticket question.
- Write for an Indian classroom with NCERT textbooks.
- No preamble, no closing note, no markdown symbols like ** or #. Start with the first heading.`;

    const text = await askAI(prompt, onNote);
    const fields = lessonFieldsFromText(text);
    return Object.assign({}, solid, fields, { doc: text, model: model ? model.name : '' });
  }

  async function aiPaper(a, onNote) {
    const list = (a.chapterIds || []).map((id) => {
      const c = CHAPTER_INDEX[id];
      return c ? `Chapter ${c.no} — ${c.title}` : '';
    }).filter(Boolean);

    const prompt = `You are an experienced Indian school Social Science teacher. Write one complete question paper.

Grade: ${a.grade}
Subject: ${a.subject}
Type of test: ${a.kind}
Total marks: ${a.totalMarks}
Mark distribution to keep exactly:
${a.marks}
Chapters: ${list.join('; ') || 'recent chapters'}

Rules:
- Plain text only. No markdown symbols like ** or #.
- First line: the paper title. Then lines for Class, Subject, Time and Maximum marks.
- Then a short "General instructions:" block with 3-4 points.
- Then the sections in the same order and with the same marks as the distribution above.
- Number every question across the whole paper. Put the marks in brackets at the end, like (1 mark).
- Questions must be based on the given NCERT chapters and suit the grade.
- End with the total marks line. Do not write an answer key.`;

    return (await askAI(prompt, onNote)).trim();
  }

  const VERBS = ['Explain', 'Describe', 'Give two examples of', 'Write short notes on', 'Why is it important to study', 'Compare'];

  function templatePaper(a) {
    const chs = (a.chapterIds || []).map(chapterLabel).filter(Boolean);
    const topic = chs.length ? chs.join('; ') : (a.subject || 'the chapter');
    const lines = [
      a.title || 'Test paper',
      `Class: ${a.grade || ''}    Subject: ${a.subject || ''}`,
      `Maximum marks: ${a.totalMarks || ''}`,
      '',
      'General instructions:',
      '1. All questions are compulsory.',
      '2. Write the answers in the answer sheet.',
      '3. Marks for each question are given in brackets.',
      '',
    ];
    const rows = (a.marks || suggestMarks(a.totalMarks, a.pattern)).split('\n').filter((l) => l.includes('×'));
    let n = 1;
    rows.forEach((row) => {
      const m = row.match(/^(.*?):\s*(\d+)\s*×\s*(\d+)/);
      if (!m) return;
      lines.push(m[1].toUpperCase());
      const count = Math.min(Number(m[2]), 10);
      for (let i = 0; i < count; i += 1) {
        const verb = VERBS[(n + i) % VERBS.length];
        lines.push(`${n}. ${verb} ${topic}. (${m[3]} mark${Number(m[3]) === 1 ? '' : 's'})`);
        n += 1;
      }
      lines.push('');
    });
    lines.push(`Total: ${a.totalMarks || ''} marks`);
    return lines.join('\n');
  }

  /* ---------------- documents ---------------- */
  let docType = null;
  let docId = null;
  const docModal = $('#docModal');

  function planDocText(item) {
    if (item.doc && item.doc.trim()) return item.doc;
    const parts = [];
    if (item.chapter) parts.push(item.chapter);
    parts.push(`Learning objectives:\n${item.objectives || '—'}`);
    parts.push(`Lesson flow:\n${item.activities || '—'}`);
    parts.push(`Materials:\n${item.materials || '—'}`);
    parts.push(`Check for understanding:\n${item.assessment || '—'}`);
    parts.push(`Homework:\n${item.homework || '—'}`);
    return parts.join('\n\n');
  }

  function docTitleOf(type, item) {
    if (type === 'lessons') return item.topic || 'Lesson plan';
    return item.title || 'Question paper';
  }

  function docMetaOf(type, item) {
    if (type === 'lessons') {
      return [
        className(item.classId), item.duration,
        item.date ? `Date: ${fmt(item.date, { day: 'numeric', month: 'long', year: 'numeric' })}` : '',
        item.chapter,
      ].filter(Boolean).join(' · ');
    }
    const chs = item.chapters || (item.chapterIds || []).map(chapterLabel).filter(Boolean).join(', ');
    return [
      className(item.classId) || item.grade, item.subject, item.kind,
      item.totalMarks ? `${item.totalMarks} marks` : '',
      item.due ? `Date: ${fmt(item.due, { day: 'numeric', month: 'long', year: 'numeric' })}` : '',
      chs,
    ].filter(Boolean).join(' · ');
  }

  function openDoc(type, id) {
    const item = state[type].find((x) => x.id === id);
    if (!item) return;
    docType = type;
    docId = id;
    $('#docTitle').textContent = type === 'lessons' ? 'Lesson plan' : 'Question paper';
    $('#docSub').textContent = [docTitleOf(type, item), docMetaOf(type, item)].filter(Boolean).join(' — ');
    $('#docBody').value = type === 'lessons'
      ? planDocText(item)
      : (item.paper && item.paper.trim() ? item.paper : 'This paper has no text yet. Build it with AI from the Tests & assignments page, or write it here.');
    docModal.showModal();
    $('#docBody').focus();
  }

  function saveDoc() {
    if (!docType || !docId) return null;
    const item = state[docType].find((x) => x.id === docId);
    if (!item) return null;
    const text = $('#docBody').value;
    if (docType === 'lessons') item.doc = text; else item.paper = text;
    persist();
    return item;
  }

  function docHTMLPage(title, meta, body) {
    const lines = String(body || '').split(/\r?\n/);
    const inner = lines.map((line) => {
      const t = line.trim();
      if (!t) return '';
      const isHead = t.length <= 70 && !/[.!?]$/.test(t) && (t.endsWith(':') || (t === t.toUpperCase() && /[A-Z]/.test(t)));
      if (isHead) return `<h2>${esc(t.replace(/:$/, ''))}</h2>`;
      return `<p>${esc(t)}</p>`;
    }).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>
        @page { margin: 18mm; }
        body { font-family: Georgia, 'Times New Roman', serif; color: #1b1b1b; font-size: 11.5pt; line-height: 1.55; margin: 0; }
        h1 { font-size: 19pt; margin: 0 0 4px; }
        h2 { font-size: 12.5pt; margin: 18px 0 6px; }
        p { margin: 0 0 6px; white-space: pre-wrap; }
        .meta { color: #555; font-size: 10pt; margin-bottom: 16px; }
        .rule { border-top: 1px solid #bbb; margin: 12px 0 16px; }
      </style></head><body>
      <h1>${esc(title)}</h1>
      ${meta ? `<p class="meta">${esc(meta)}</p>` : ''}
      <div class="rule"></div>
      ${inner || '<p></p>'}
      </body></html>`;
  }

  function docParts() {
    if (!docType || !docId) return null;
    const item = state[docType].find((x) => x.id === docId);
    if (!item) return null;
    const body = $('#docBody').value;
    return { title: docTitleOf(docType, item), meta: docMetaOf(docType, item), body };
  }

  $('#docSave').addEventListener('click', () => {
    saveDoc();
    render();
    const btn = $('#docSave');
    btn.textContent = 'Saved';
    setTimeout(() => { btn.textContent = 'Save'; }, 1400);
  });

  $('#docWord').addEventListener('click', () => {
    saveDoc();
    const p = docParts();
    if (!p) return;
    const html = docHTMLPage(p.title, p.meta, p.body);
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${p.title.replace(/[^\w\- ]+/g, '').slice(0, 60) || 'document'}.doc`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  });

  $('#docPdf').addEventListener('click', () => {
    saveDoc();
    const p = docParts();
    if (!p) return;
    const frame = document.createElement('iframe');
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    document.body.appendChild(frame);
    const doc = frame.contentWindow.document;
    doc.open();
    doc.write(docHTMLPage(p.title, p.meta, p.body));
    doc.close();
    setTimeout(() => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
      setTimeout(() => frame.remove(), 60000);
    }, 300);
  });

  /* ---------------- test paper builder ---------------- */
  const paperModal = $('#paperModal');

  function paintPaperChapters() {
    const grade = $('#paperGrade').value;
    $('#paperChapters').innerHTML = chapterBoxHTML(grade, []);
    const match = state.classes.find((c) => c.grade === grade);
    if (match) $('#paperClass').value = match.id;
  }

  function openPaperBuilder() {
    $('#paperGrade').innerHTML = GRADES.map((g) => `<option value="${g}">${g}</option>`).join('');
    $('#paperClass').innerHTML = `<option value="">No class / general</option>` + state.classes
      .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    $('#paperTotal').innerHTML = MARK_TOTALS.map((m) => `<option value="${m}"${m === 50 ? ' selected' : ''}>${m} marks</option>`).join('');
    $('#paperPattern').innerHTML = PATTERNS.map((p) => `<option${p === 'MCQ + theory' ? ' selected' : ''}>${p}</option>`).join('');
    $('#paperDate').value = '';
    $('#paperStatus').textContent = '';
    paintPaperChapters();
    paintAIHints();
    paperModal.showModal();
  }

  $('#paperGrade').addEventListener('change', paintPaperChapters);

  $('#paperForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const grade = $('#paperGrade').value;
    const chapterIds = Array.from($('#paperChapters').querySelectorAll('[data-chapter]:checked')).map((c) => c.value);
    const totalMarks = Number($('#paperTotal').value) || 50;
    const pattern = $('#paperPattern').value;
    const kind = $('#paperKind').value;
    const subject = $('#paperSubject').value;
    const chLabels = chapterIds.map(chapterLabel).filter(Boolean);
    const item = {
      title: `${kind} — ${chLabels.length ? chLabels[0].replace(/^Ch \d+ · /, '') : subject}`,
      kind, subject, grade,
      classId: $('#paperClass').value,
      due: $('#paperDate').value,
      totalMarks, pattern,
      marks: suggestMarks(totalMarks, pattern),
      chapterIds,
      chapters: chLabels.join(', '),
      status: 'Draft',
      paper: '',
    };

    const useAI = $('#paperAI').checked && aiReady();
    const submit = $('#paperSubmit');
    const status = $('#paperStatus');
    if (useAI) {
      submit.disabled = true;
      submit.textContent = 'Writing…';
      status.textContent = 'The AI is writing the questions. This can take a few seconds.';
    }

    let paper = '';
    if (useAI) {
      try {
        paper = await aiPaper(item, (note) => { status.textContent = note; });
      } catch (err) {
        status.textContent = '';
        alert(`The AI is busy right now and could not write the paper.\n\nI made a template paper instead. You can edit it, or try AI again in a few minutes.\n\n(${err.message})`);
      }
    }
    if (!paper) paper = templatePaper(item);
    item.paper = paper;

    submit.disabled = false;
    submit.textContent = 'Write the paper';
    status.textContent = '';
    paperModal.close();
    openForm('assignments', null, item);
  });

