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
    const used = new Set();
    /* Gather every section whose heading matches, so school formats with their own headings still fill the plan. */
    const pick = (...keys) => {
      const hits = sections.filter((sec, i) => !used.has(i)
        && keys.some((k) => (sec.head || '').toLowerCase().includes(k)) && used.add(i));
      if (hits.length === 1) return hits[0].body.join('\n').trim();
      return hits.map((h) => `${h.head}:\n${h.body.join('\n')}`.trim()).join('\n\n').trim();
    };
    return {
      objectives: pick('objective', 'outcome', 'aim', 'goal'),
      materials: pick('material', 'resource', 'aid', 'equipment'),
      homework: pick('homework', 'home assignment', 'assignment', 'follow'),
      assessment: pick('check', 'assess', 'evaluat', 'recap', 'exit', 'question'),
      activities: pick('flow', 'activit', 'main', 'warm', 'step', 'introduc', 'presentation', 'development', 'procedure', 'teaching', 'starter', 'closure', 'conclusion', 'previous', 'motivation'),
    };
  }

  /* ---------------- AI drafts ---------------- */
  async function aiLessonDraft(o, onNote) {
    const ch = o.chapterId ? CHAPTER_INDEX[o.chapterId] : null;
    const model = state.models.find((m) => m.id === o.modelId) || null;
    const topic = String(o.topic || '').trim() || (ch ? ch.title : 'the topic');
    const solid = draftLesson(o);

    const prompt = `You are an experienced Indian school teacher. Write one complete lesson plan in clear, simple English.

Grade: ${o.grade}
Subject: Social Science
${ch ? `NCERT chapter: Chapter ${ch.no} — ${ch.title}` : ''}
Topic: ${topic}
Lesson length: ${o.length} minutes

${model ? `The school's model lesson plan is below, between the lines. Follow its layout exactly: the same headings, in the same order, with the same kind of content and the same level of detail under each. Replace the model's topic with this lesson's topic. Write every heading on its own line, ending with a colon.
-----
${modelExcerpt(model)}
-----` : `Use exactly these section headings, each on its own line ending with a colon, in this order:
${['Learning objectives', 'Lesson flow', 'Materials', 'Check for understanding', 'Homework'].map((h) => `${h}:`).join('\n')}`}
${o.notes ? `\nThe teacher's own notes for this lesson: ${o.notes}\n` : ''}
Rules:
- The lesson flow must list steps with minutes in brackets, and the minutes must add up to ${o.length}.
- Learning objectives start with action verbs (explain, identify, compare, locate, analyse).
- Include 2-3 questions the teacher can ask and one exit-ticket question.
- Write for an Indian classroom with NCERT textbooks.
- No preamble, no closing note, no markdown symbols like ** or #. Start with the first heading.`;

    const text = await askAI(prompt, onNote);
    const fields = lessonFieldsFromText(text);
    Object.keys(fields).forEach((k) => { if (!fields[k]) delete fields[k]; });
    return Object.assign({}, solid, fields, { doc: text, model: model ? model.name : '' });
  }

  const KEY_MARK = '=== ANSWER KEY ===';

  const TYPE_RULES = {
    MCQ: 'four options written (a) (b) (c) (d) on the lines below the question; only one is correct',
    'Fill in the blanks': 'one blank written as ________ in each sentence',
    'True / False': 'a statement the student marks True or False',
    'Very short answer': 'answerable in one or two sentences',
    'Short answer': 'answerable in 60–80 words',
    'Long answer': 'answerable in 120–150 words; you may add "or" with an internal choice',
    'Source based': 'write a short source passage of 60–100 words yourself, then 2–4 sub-questions that add up to the marks',
    'Map work': 'tell the student what to locate and label on an outline map of India or the world',
    'Case based': 'a short real-life case of 50–80 words, then sub-questions that add up to the marks',
    'Practical / viva': 'an oral or hands-on task the teacher can check',
  };

  function paperChapters(a) {
    return (a.chapterIds || []).map((id) => {
      const c = CHAPTER_INDEX[id];
      return c ? `Chapter ${c.no} — ${c.title} (${c.book})` : '';
    }).filter(Boolean);
  }

  async function aiPaper(a, onNote) {
    const list = paperChapters(a);
    const secs = parseSections(a.marks);
    const model = state.models.find((m) => m.id === a.modelId) || null;
    const syllabus = [list.join('; '), a.topics].filter(Boolean).join('. Focus: ') || 'recent chapters';

    const prompt = `You are an experienced Indian school ${a.subject} teacher. Write one complete question paper.

Grade: ${a.grade}
Subject: ${a.subject}
Type of test: ${a.kind}
Time allowed: ${a.timeAllowed || timeFor(a.kind, a.totalMarks)}
Total marks: ${a.totalMarks}
Difficulty: ${a.difficulty || 'Mixed (easy, medium, hard)'}
${a.subject === 'Social Science' ? 'NCERT chapters' : 'Chapters / topics'}: ${syllabus}

Sections — keep these exactly, in this order, with these numbers of questions and marks:
${(secs.length ? secs : parseSections(suggestMarks(a.totalMarks, a.pattern))).map((x) => `- ${x.name}: ${x.count} questions × ${x.per} mark${x.per === 1 ? '' : 's'} (${x.type}: ${TYPE_RULES[x.type] || 'suits the marks'})`).join('\n')}
${model ? `\nThe school's model question paper is below, between the lines. Copy its layout: the header lines, the instructions style, how sections are named, and how marks are shown. Use the section plan above for the questions themselves.
-----
${modelExcerpt(model)}
-----\n` : ''}
Rules:
- Plain text only. No markdown symbols like ** or #.
- Start with the paper title. Then lines for Class, Subject, Time allowed and Maximum marks.
- Then a short "General instructions:" block with 3-5 points.
- Write each section heading in CAPITALS on its own line, with the marks for that section.
- Number every question across the whole paper. Put the marks in brackets at the end, like (1 mark).
- Questions must come from the given ${a.subject === 'Social Science' ? 'NCERT chapters' : 'topics'}, suit ${a.grade} students, and match the difficulty.
- Do not repeat a question. Mix recall, understanding and application questions.
- End the paper with the total marks line.
${a.withKey ? `- After the paper, write a line with exactly ${KEY_MARK} and then the answer key: the question number and the correct answer for every question (the option letter for MCQs, the main points for written answers).` : '- Do not write an answer key.'}`;

    const text = (await askAI(prompt, onNote)).trim();
    const at = text.indexOf(KEY_MARK);
    if (at < 0) return { paper: text, answerKey: '' };
    return { paper: text.slice(0, at).trim(), answerKey: text.slice(at + KEY_MARK.length).trim() };
  }

  const VERBS = ['Explain', 'Describe', 'Give two examples from', 'Write short notes on', 'Why is it important to study', 'Compare two ideas from'];

  function templateQuestion(type, topic, n, per) {
    const m = `(${per} mark${Number(per) === 1 ? '' : 's'})`;
    switch (type) {
      case 'MCQ': return `${n}. ______________________________ ${m}\n   (a) ________   (b) ________   (c) ________   (d) ________`;
      case 'Fill in the blanks': return `${n}. ______________ ________ ______________. ${m}`;
      case 'True / False': return `${n}. ______________________________ (True / False) ${m}`;
      case 'Map work': return `${n}. On the outline map, locate and label: ________, ________. ${m}`;
      case 'Source based': return `${n}. Read the source below and answer the questions. ${m}\n   [Source passage]\n   (i) ________  (ii) ________`;
      case 'Case based': return `${n}. Read the case below and answer the questions. ${m}\n   [Case]\n   (i) ________  (ii) ________`;
      default: return `${n}. ${VERBS[n % VERBS.length]} ${topic}. ${m}`;
    }
  }

  function templatePaper(a) {
    const chs = (a.chapterIds || []).map(chapterLabel).filter(Boolean);
    const topic = chs.length ? chs.join('; ') : (a.topics || a.subject || 'the chapter');
    const lines = [
      a.title || 'Test paper',
      `Class: ${a.grade || ''}    Subject: ${a.subject || ''}`,
      `Time allowed: ${a.timeAllowed || timeFor(a.kind, a.totalMarks)}    Maximum marks: ${a.totalMarks || ''}`,
      '',
      'General instructions:',
      '1. All questions are compulsory.',
      '2. Write the answers in the answer sheet.',
      '3. Marks for each question are given in brackets.',
      '',
    ];
    const secs = parseSections(a.marks || suggestMarks(a.totalMarks, a.pattern));
    const key = ['Answer key', ''];
    let n = 1;
    secs.forEach((sec) => {
      lines.push(`${sec.name.toUpperCase()} (${sec.count} × ${sec.per} = ${sec.count * sec.per} MARKS)`);
      const count = Math.min(sec.count, 40);
      for (let i = 0; i < count; i += 1) {
        lines.push(templateQuestion(sec.type, topic, n, sec.per));
        key.push(`${n}. ________`);
        n += 1;
      }
      lines.push('');
    });
    lines.push(`Total: ${a.totalMarks || ''} marks`);
    return { paper: lines.join('\n'), answerKey: a.withKey ? key.join('\n') : '' };
  }

  /* ---------------- documents ---------------- */
  let docType = null;
  let docId = null;
  let docPart = 'paper';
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

  function partText(item) {
    if (docType === 'lessons') return planDocText(item);
    if (docPart === 'answerKey') return item.answerKey && item.answerKey.trim() ? item.answerKey : '';
    return item.paper && item.paper.trim() ? item.paper : '';
  }

  function paintDocPart() {
    const item = state[docType].find((x) => x.id === docId);
    if (!item) return;
    $('#docTitle').textContent = docType === 'lessons' ? 'Lesson plan' : (docPart === 'answerKey' ? 'Answer key' : 'Question paper');
    $('#docBody').value = partText(item);
    $('#docBody').placeholder = docType === 'lessons' ? '' : (docPart === 'answerKey'
      ? 'No answer key yet. Write it here, or build the paper again with “Also write an answer key” ticked.'
      : 'This paper has no text yet. Build it with AI from the Tests & assignments page, or write it here.');
    Array.from($('#docParts').children).forEach((b) => b.classList.toggle('on', b.dataset.part === docPart));
    setDocView('edit');
  }

  function openDoc(type, id) {
    const item = state[type].find((x) => x.id === id);
    if (!item) return;
    docType = type;
    docId = id;
    docPart = 'paper';
    $('#docSub').textContent = [docTitleOf(type, item), docMetaOf(type, item)].filter(Boolean).join(' — ');
    $('#docParts').hidden = type !== 'assignments';
    $('#docFill').hidden = !(type === 'lessons' && item.fill);
    paintDocPart();
    docModal.showModal();
    $('#docBody').focus();
  }

  function saveDoc() {
    if (!docType || !docId) return null;
    const item = state[docType].find((x) => x.id === docId);
    if (!item) return null;
    const text = $('#docBody').value;
    if (docType === 'lessons') item.doc = text;
    else item[docPart] = text;
    persist();
    return item;
  }

  const isHeadLine = (t) => t.length <= 80 && !/[.!?]$/.test(t) && !/^\d+[.)]/.test(t)
    && (t.endsWith(':') || (t === t.toUpperCase() && /[A-Z]{3}/.test(t)));

  function docHTMLPage(title, meta, body) {
    const lines = String(body || '').split(/\r?\n/);
    const inner = lines.map((line) => {
      const t = line.trim();
      if (!t) return '<div class="gap"></div>';
      if (isHeadLine(t)) return `<h2>${esc(t.replace(/:$/, ''))}</h2>`;
      const indent = /^\s{2,}/.test(line) || /^\(?[a-d]\)|^\(?[ivx]+\)/i.test(t);
      return `<p${indent ? ' class="in"' : ''}>${esc(t)}</p>`;
    }).join('');
    return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
      <style>
        @page { margin: 18mm; }
        body { font-family: Georgia, 'Times New Roman', serif; color: #1b1b1b; font-size: 11.5pt; line-height: 1.5; margin: 0; padding: 4px; }
        h1 { font-size: 18pt; margin: 0 0 4px; }
        h2 { font-size: 12.5pt; margin: 14px 0 6px; }
        p { margin: 0 0 4px; white-space: pre-wrap; }
        p.in { margin-left: 18pt; }
        .gap { height: 6px; }
        .meta { color: #555; font-size: 10pt; margin-bottom: 12px; }
        .rule { border-top: 1px solid #bbb; margin: 10px 0 14px; }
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
    const base = docTitleOf(docType, item);
    const title = docType === 'assignments' && docPart === 'answerKey' ? `${base} — Answer key` : base;
    return { title, meta: docMetaOf(docType, item), body };
  }

  function setDocView(view) {
    const preview = view === 'preview';
    document.querySelectorAll('[data-docview]').forEach((b) => b.classList.toggle('on', b.dataset.docview === view));
    $('#docBody').hidden = preview;
    $('#docPreview').hidden = !preview;
    if (preview) {
      const p = docParts();
      if (p) $('#docPreview').srcdoc = docHTMLPage(p.title, p.meta, p.body);
    }
  }

  docModal.addEventListener('click', (e) => {
    const v = e.target.closest('[data-docview]');
    if (v) { setDocView(v.dataset.docview); return; }
    const part = e.target.closest('[data-part]');
    if (part && part.dataset.part !== docPart) {
      saveDoc();
      docPart = part.dataset.part;
      paintDocPart();
    }
  });

  $('#docSave').addEventListener('click', () => {
    saveDoc();
    render();
    const btn = $('#docSave');
    btn.textContent = 'Saved';
    setTimeout(() => { btn.textContent = 'Save'; }, 1400);
  });

  const fileNameOf = (title) => title.replace(/[^\w\- ]+/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'document';

  function downloadBlob(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function docxBlob(p) {
    await loadScript(LIBS.docx);
    const D = window.docx;
    const run = (text, o) => new D.TextRun(Object.assign({ text, font: 'Times New Roman', size: 23 }, o || {}));
    const kids = [
      new D.Paragraph({ children: [run(p.title, { bold: true, size: 34 })], spacing: { after: 80 } }),
    ];
    if (p.meta) kids.push(new D.Paragraph({ children: [run(p.meta, { size: 19, color: '555555' })], spacing: { after: 200 } }));
    kids.push(new D.Paragraph({ border: { bottom: { style: D.BorderStyle.SINGLE, size: 6, color: 'BBBBBB', space: 1 } }, spacing: { after: 200 } }));
    String(p.body || '').split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) { kids.push(new D.Paragraph({ children: [], spacing: { after: 60 } })); return; }
      if (isHeadLine(t)) {
        kids.push(new D.Paragraph({ children: [run(t.replace(/:$/, ''), { bold: true, size: 25 })], spacing: { before: 200, after: 80 }, keepNext: true }));
        return;
      }
      const indent = /^\s{2,}/.test(line) || /^\(?[a-d]\)|^\(?[ivx]+\)/i.test(t);
      kids.push(new D.Paragraph({ children: [run(t)], spacing: { after: 60, line: 300 }, indent: indent ? { left: 360 } : undefined }));
    });
    const doc = new D.Document({
      creator: 'Lesson Ledger',
      title: p.title,
      sections: [{ properties: { page: { margin: { top: 1000, bottom: 1000, left: 1000, right: 1000 } } }, children: kids }],
    });
    return D.Packer.toBlob(doc);
  }

  $('#docFill').addEventListener('click', () => {
    const item = saveDoc();
    if (item && item.fill) openLessonFill(item.id);
  });

  $('#docWord').addEventListener('click', async () => {
    saveDoc();
    const p = docParts();
    if (!p) return;
    const btn = $('#docWord');
    btn.disabled = true;
    btn.textContent = 'Making the file…';
    try {
      downloadBlob(await docxBlob(p), `${fileNameOf(p.title)}.docx`);
    } catch (err) {
      /* No internet for the helper file: fall back to a Word-readable web page. */
      const html = docHTMLPage(p.title, p.meta, p.body);
      downloadBlob(new Blob(['\ufeff', html], { type: 'application/msword' }), `${fileNameOf(p.title)}.doc`);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Download Word';
    }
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
  let sections = [];

  function paintPaperChapters() {
    const grade = $('#paperGrade').value;
    const isSS = $('#paperSubject').value === 'Social Science';
    $('#paperChapterField').hidden = !isSS;
    $('#paperTopicsLabel').textContent = isSS ? 'Topics to focus on (optional)' : 'Chapters or topics for this test';
    $('#paperTopics').placeholder = isSS ? 'The monsoon; climate regions of India' : 'Ch 4 Fractions; Ch 5 Decimals';
    if (isSS) $('#paperChapters').innerHTML = chapterBoxHTML(grade, []);
    const match = state.classes.find((c) => c.grade === grade);
    if (match) $('#paperClass').value = match.id;
  }

  function paintSections() {
    $('#paperSections').innerHTML = `<div class="sec-row sec-headrow" aria-hidden="true">
        <span>Section name</span><span>Question type</span><span>Questions</span><span>Marks each</span><span>Marks</span><span></span>
      </div>` + sections.map((x, i) => `<div class="sec-row" data-sec="${i}">
        <input type="text" value="${esc(x.name)}" data-k="name" aria-label="Section name">
        <select data-k="type" aria-label="Question type">${Q_TYPES.map((t) => `<option${t === x.type ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <input type="number" min="1" step="1" value="${esc(x.count)}" data-k="count" aria-label="Number of questions">
        <input type="number" min="0.5" step="0.5" value="${esc(x.per)}" data-k="per" aria-label="Marks for each question">
        <span class="sec-marks">${esc(x.count * x.per)}</span>
        <button class="icon-btn del tiny" type="button" data-sec-del="${i}" aria-label="Remove section" ${sections.length < 2 ? 'disabled' : ''}>✕</button>
      </div>`).join('');
    paintSectionTotal();
  }

  function paintSectionTotal() {
    const total = Number($('#paperTotal').value) || 0;
    const sum = sectionMarks(sections);
    const el = $('#sectionsTotal');
    el.textContent = sum === total ? `Adds up to ${total} marks ✓` : `Adds up to ${sum} of ${total} marks — change a section`;
    el.classList.toggle('off', sum !== total);
    $$('#paperSections .sec-row[data-sec]').forEach((row) => {
      const x = sections[Number(row.dataset.sec)];
      row.querySelector('.sec-marks').textContent = x ? x.count * x.per : '';
    });
  }

  function resetSections() {
    const pattern = $('#paperPattern').value;
    if (pattern === 'Custom') {
      if (!sections.length) sections = patternSections($('#paperTotal').value, 'MCQ + theory');
    } else {
      sections = patternSections($('#paperTotal').value, pattern);
    }
    paintSections();
  }

  $('#paperSections').addEventListener('input', (e) => {
    const row = e.target.closest('[data-sec]');
    if (!row) return;
    const x = sections[Number(row.dataset.sec)];
    const k = e.target.dataset.k;
    if (!x || !k) return;
    x[k] = k === 'count' || k === 'per' ? Math.max(0, Number(e.target.value) || 0) : e.target.value;
    if (k === 'type' && /^Section [A-Z] — /.test(x.name)) {
      x.name = x.name.replace(/ — .*/, ` — ${x.type}`);
      row.querySelector('[data-k="name"]').value = x.name;
    }
    $('#paperPattern').value = 'Custom';
    paintSectionTotal();
  });
  $('#paperSections').addEventListener('change', (e) => {
    if (e.target.matches('select[data-k]')) e.target.dispatchEvent(new Event('input', { bubbles: true }));
  });

  $('#paperSections').addEventListener('click', (e) => {
    const del = e.target.closest('[data-sec-del]');
    if (!del || sections.length < 2) return;
    sections.splice(Number(del.dataset.secDel), 1);
    $('#paperPattern').value = 'Custom';
    paintSections();
  });

  $('#addSection').addEventListener('click', () => {
    const letter = String.fromCharCode(65 + sections.length);
    const left = Math.max(1, (Number($('#paperTotal').value) || 0) - sectionMarks(sections));
    sections.push({ name: `Section ${letter} — Short answer`, type: 'Short answer', count: Math.max(1, Math.floor(left / 3)) || 1, per: 3 });
    $('#paperPattern').value = 'Custom';
    paintSections();
  });

  function openPaperBuilder() {
    $('#paperGrade').innerHTML = GRADES.map((g) => `<option value="${g}">${g}</option>`).join('');
    $('#paperClass').innerHTML = `<option value="">No class / general</option>` + state.classes
      .map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
    $('#paperTotal').innerHTML = MARK_TOTALS.map((m) => `<option value="${m}"${m === 50 ? ' selected' : ''}>${m} marks</option>`).join('');
    $('#paperPattern').innerHTML = PATTERNS.map((p) => `<option${p === 'MCQ + theory' ? ' selected' : ''}>${p}</option>`).join('');
    $('#paperDifficulty').innerHTML = DIFFICULTY.map((d, i) => `<option${i === 1 ? ' selected' : ''}>${d}</option>`).join('');
    $('#paperTime').innerHTML = TIMES.map((t) => `<option>${t}</option>`).join('');
    const kd = KIND_DEFAULTS[$('#paperKind').value];
    if (kd) { $('#paperTotal').value = String(kd[0]); $('#paperPattern').value = kd[1]; }
    $('#paperTime').value = timeFor($('#paperKind').value, $('#paperTotal').value);
    const papers = modelsOf('paper');
    $('#paperModel').innerHTML = `<option value="">Standard layout</option>` + papers
      .map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('');
    if (papers.length) $('#paperModel').value = papers[papers.length - 1].id;
    $('#paperDate').value = '';
    $('#paperTopics').value = '';
    $('#paperStatus').textContent = '';
    sections = [];
    paintPaperChapters();
    resetSections();
    paintAIHints();
    paperModal.showModal();
  }

  /* A weekly test is short; an end term exam is long. Pick sensible defaults when the type changes. */
  const KIND_DEFAULTS = {
    'Weekly class test': [20, 'Objective mix (MCQ, blanks, true/false)'],
    'Chapter test': [25, 'MCQ + theory'],
    'Unit test': [40, 'MCQ + theory'],
    'Half-yearly exam': [80, 'CBSE style (MCQ, short, long, source, map)'],
    'End term exam': [80, 'CBSE style (MCQ, short, long, source, map)'],
    Assignment: [20, 'Fully theory'],
  };

  $('#paperKind').addEventListener('change', () => {
    const d = KIND_DEFAULTS[$('#paperKind').value];
    if (d) {
      $('#paperTotal').value = String(d[0]);
      $('#paperPattern').value = d[1];
    }
    $('#paperTime').value = timeFor($('#paperKind').value, $('#paperTotal').value);
    resetSections();
  });
  $('#paperTotal').addEventListener('change', () => {
    $('#paperTime').value = timeFor($('#paperKind').value, $('#paperTotal').value);
    if ($('#paperPattern').value === 'Custom') paintSectionTotal(); else resetSections();
  });
  $('#paperPattern').addEventListener('change', resetSections);
  $('#paperGrade').addEventListener('change', paintPaperChapters);
  $('#paperSubject').addEventListener('change', paintPaperChapters);

  $('#paperForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const grade = $('#paperGrade').value;
    const subject = $('#paperSubject').value;
    const isSS = subject === 'Social Science';
    const chapterIds = isSS ? Array.from($('#paperChapters').querySelectorAll('[data-chapter]:checked')).map((c) => c.value) : [];
    const topics = $('#paperTopics').value.trim();
    const totalMarks = Number($('#paperTotal').value) || 50;
    const pattern = $('#paperPattern').value;
    const kind = $('#paperKind').value;
    const status = $('#paperStatus');

    if (isSS && !chapterIds.length && !topics) { status.textContent = 'Tick at least one chapter, or write the topics.'; return; }
    if (!isSS && !topics) { status.textContent = 'Write the chapters or topics for this test.'; return; }
    const secs = sections.filter((x) => x.count > 0 && x.per > 0);
    if (sectionMarks(secs) !== totalMarks
      && !confirm(`The sections add up to ${sectionMarks(secs)} marks, not ${totalMarks}. Make the paper anyway?`)) return;

    const chLabels = chapterIds.map(chapterLabel).filter(Boolean);
    const item = {
      title: `${kind} — ${chLabels.length ? chLabels[0].replace(/^Ch \d+ · /, '') + (chLabels.length > 1 ? ` and ${chLabels.length - 1} more` : '') : (topics || subject)}`,
      kind, subject, grade,
      classId: $('#paperClass').value,
      due: $('#paperDate').value,
      totalMarks, pattern,
      marks: sectionsToText(secs, totalMarks),
      chapterIds,
      chapters: chLabels.join(', '),
      topics,
      difficulty: $('#paperDifficulty').value,
      timeAllowed: $('#paperTime').value,
      modelId: $('#paperModel').value,
      withKey: $('#paperKey').checked,
      status: 'Draft',
      paper: '',
      answerKey: '',
    };

    const useAI = $('#paperAI').checked && aiReady();
    const submit = $('#paperSubmit');
    if (useAI) {
      submit.disabled = true;
      submit.textContent = 'Writing…';
      status.textContent = 'The AI is writing the questions. A long paper can take up to a minute.';
    }

    let out = null;
    if (useAI) {
      try {
        out = await aiPaper(item, (note) => { status.textContent = note; });
      } catch (err) {
        status.textContent = '';
        alert(`The AI is busy right now and could not write the paper.\n\nI made a template paper instead. You can edit it, or try AI again in a few minutes.\n\n(${err.message})`);
      }
    }
    if (!out || !out.paper) out = templatePaper(item);
    item.paper = out.paper;
    item.answerKey = out.answerKey || '';
    delete item.withKey;

    submit.disabled = false;
    submit.textContent = 'Write the paper';
    status.textContent = '';
    paperModal.close();
    openForm('assignments', null, item);
  });
