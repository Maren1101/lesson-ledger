'use strict';

  /* =====================================================================
     Fill the school's own lesson-plan file in its exact format.
     The teacher uploads a .docx or .pdf. The planner keeps the file,
     finds every table cell (and labelled line), asks the AI to fill
     only those cells, then writes the words back into the same file:
       .docx — edited in place: same tables, merges, fonts, borders.
       .pdf  — the old words in each changed cell are covered and the new
               words are written inside the same cell box.
     ===================================================================== */

  /* ---------------- the original files (IndexedDB: localStorage is too small) ---------------- */
  const FILE_DB = 'lessonLedger.files';

  function fileDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) { reject(new Error('This browser cannot keep files. Try Chrome, Edge or Firefox.')); return; }
      const req = indexedDB.open(FILE_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore('files');
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('The file store could not be opened.'));
    });
  }

  async function fileTx(mode, job) {
    const db = await fileDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('files', mode);
      const req = job(tx.objectStore('files'));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error || new Error('The file could not be stored.'));
      tx.onabort = () => reject(tx.error || new Error('The browser storage is full.'));
    });
  }

  const putTemplateFile = (id, rec) => fileTx('readwrite', (s) => s.put(rec, id));
  const getTemplateFile = (id) => fileTx('readonly', (s) => s.get(id));
  const allTemplateIds = () => fileTx('readonly', (s) => s.getAllKeys());
  function dropTemplateFile(id) { return fileTx('readwrite', (s) => s.delete(id)).catch(() => {}); }

  const templateKind = (name) => {
    const n = String(name || '').toLowerCase();
    if (n.endsWith('.docx')) return 'docx';
    if (n.endsWith('.pdf')) return 'pdf';
    return '';
  };

  /* Keep an uploaded model file so it can be filled later. */
  async function keepTemplateFile(model, file) {
    const kind = templateKind(file && file.name);
    if (!kind) return false;
    const bytes = await readAs(file, 'buffer');
    await putTemplateFile(model.id, { name: file.name, kind, bytes });
    model.file = { name: file.name, kind, size: file.size };
    return true;
  }

  const hasTemplateFile = (m) => Boolean(m && m.file && m.file.kind);

  /* ---------------- shared helpers ---------------- */
  const norm = (s) => String(s || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ').trim().toLowerCase();

  /* "Grade:", "Learning Objectives:", "Duration:" — a short label at the start of a line. */
  function labelOf(line) {
    const m = /^\s*([^:\n]{1,45}?:)/.exec(String(line || ''));
    if (!m || !/[A-Za-zऀ-ॿ]/.test(m[1]) || /https?:$/i.test(m[1])) return '';
    return m[1].trim();
  }

  const BULLET_RE = /^\s*([•●▪◦○■□➢►\-–*]|\d{1,2}[.)]|\(?[a-h]\))\s+/;

  /* ---------------- .docx: read the cells ---------------- */
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const XML_NS = 'http://www.w3.org/XML/1998/namespace';
  const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

  const wKids = (el, name) => Array.from(el.childNodes)
    .filter((n) => n.nodeType === 1 && n.namespaceURI === W_NS && (!name || n.localName === name));
  const wFirst = (el, name) => wKids(el, name)[0] || null;

  /* Paragraphs and tables in reading order; content controls are see-through. */
  function wBlocks(container) {
    const out = [];
    wKids(container).forEach((el) => {
      if (el.localName === 'p' || el.localName === 'tbl') out.push(el);
      else if (el.localName === 'sdt') { const c = wFirst(el, 'sdtContent'); if (c) out.push(...wBlocks(c)); }
      else if (el.localName === 'customXml' || el.localName === 'smartTag') out.push(...wBlocks(el));
    });
    return out;
  }

  /* The runs of a paragraph that carry its visible text (not text boxes or deleted text). */
  function wRuns(p) {
    const out = [];
    const walk = (el) => {
      Array.from(el.childNodes).forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.namespaceURI === W_NS && n.localName === 'r') { out.push(n); return; }
        if (n.namespaceURI === W_NS && /^(del|pPr|rPr|moveFrom)$/.test(n.localName)) return;
        if (n.localName === 'AlternateContent') return;
        walk(n);
      });
    };
    walk(p);
    return out;
  }

  function runText(r) {
    let s = '';
    Array.from(r.childNodes).forEach((n) => {
      if (n.nodeType !== 1 || n.namespaceURI !== W_NS) return;
      if (n.localName === 't') s += n.textContent;
      else if (n.localName === 'tab') s += '\t';
      else if (n.localName === 'br' || n.localName === 'cr') s += '\n';
      else if (n.localName === 'noBreakHyphen') s += '-';
    });
    return s;
  }

  const paraText = (p) => wRuns(p).map(runText).join('');

  function tcLayout(tc) {
    const pr = wFirst(tc, 'tcPr');
    const span = pr && wFirst(pr, 'gridSpan') ? Number(wFirst(pr, 'gridSpan').getAttributeNS(W_NS, 'val')) || 1 : 1;
    const vm = pr ? wFirst(pr, 'vMerge') : null;
    const vVal = vm ? vm.getAttributeNS(W_NS, 'val') : null;
    return { span, mergedAbove: Boolean(vm) && vVal !== 'restart' };
  }

  function tableRows(tbl) {
    const rows = [];
    const walk = (el) => wKids(el).forEach((k) => {
      if (k.localName === 'tr') rows.push(k);
      else if (k.localName === 'sdt') { const c = wFirst(k, 'sdtContent'); if (c) walk(c); }
    });
    walk(tbl);
    return rows;
  }

  function rowCells(tr) {
    const cells = [];
    const walk = (el) => wKids(el).forEach((k) => {
      if (k.localName === 'tc') cells.push(k);
      else if (k.localName === 'sdt') { const c = wFirst(k, 'sdtContent'); if (c) walk(c); }
    });
    walk(tr);
    return cells;
  }

  async function openDocx(bytes) {
    await loadScript(LIBS.jszip);
    const zip = await window.JSZip.loadAsync(bytes.slice(0));
    const part = zip.file('word/document.xml');
    if (!part) throw new Error('This Word file has no main document inside. Open it in Word, save it again as .docx, and upload that.');
    const xml = await part.async('string');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length) throw new Error('This Word file could not be read.');
    return { zip, doc, xml };
  }

  function docxLayout(doc) {
    const body = doc.getElementsByTagNameNS(W_NS, 'body')[0];
    const cells = [];
    let tableNo = 0;
    let paraNo = 0;

    const addTable = (tbl) => {
      tableNo += 1;
      const t = tableNo;
      tableRows(tbl).forEach((tr, r) => {
        let col = 0;
        rowCells(tr).forEach((tc) => {
          const { span, mergedAbove } = tcLayout(tc);
          const blocks = wBlocks(tc);
          const inner = blocks.filter((b) => b.localName === 'tbl');
          const paras = blocks.filter((b) => b.localName === 'p');
          if (inner.length) inner.forEach(addTable);
          else if (!mergedAbove && paras.length) {
            const text = paras.map(paraText).join('\n').replace(/\s+$/, '');
            /* Word draws list bullets itself, so they are not in the text: show them to the AI */
            const aiText = paras.map((p) => (hasNumbering(p) && paraText(p).trim() ? `• ${paraText(p)}` : paraText(p))).join('\n').replace(/\s+$/, '');
            cells.push({
              id: `T${t}.R${r + 1}.C${col + 1}`, table: t, row: r + 1, col: col + 1, span,
              text, aiText, label: labelOf(text.split('\n')[0]), paras, inTable: true,
            });
          }
          col += span;
        });
      });
    };

    wBlocks(body).forEach((b) => {
      if (b.localName === 'tbl') { addTable(b); return; }
      paraNo += 1;
      const text = paraText(b).replace(/\s+$/, '');
      if (text.trim()) cells.push({ id: `P${paraNo}`, row: 0, col: 0, span: 1, text, label: labelOf(text), paras: [b], inTable: false });
    });
    return { kind: 'docx', cells };
  }

  /* ---------------- .docx: write the new words back ---------------- */
  function wEl(doc, name) { return doc.createElementNS(W_NS, `w:${name}`); }

  function firstTextRPr(p) {
    const r = wRuns(p).find((x) => runText(x).trim());
    const pr = r ? wFirst(r, 'rPr') : null;
    return pr ? pr.cloneNode(true) : null;
  }

  function plainRPr(rPr) {
    if (!rPr) return null;
    const c = rPr.cloneNode(true);
    wKids(c).filter((k) => /^(b|bCs|u)$/.test(k.localName)).forEach((k) => c.removeChild(k));
    return c;
  }

  function makeRun(doc, text, rPr) {
    const r = wEl(doc, 'r');
    if (rPr) r.appendChild(rPr.cloneNode(true));
    String(text).split('\t').forEach((piece, i) => {
      if (i) r.appendChild(wEl(doc, 'tab'));
      if (!piece) return;
      const t = wEl(doc, 't');
      t.setAttributeNS(XML_NS, 'xml:space', 'preserve');
      t.textContent = piece;
      r.appendChild(t);
    });
    return r;
  }

  /* Remove every character after the first n in a paragraph; return the formatting of what was removed. */
  function cutParagraphAfter(p, n) {
    let acc = 0;
    let removedRPr = null;
    wRuns(p).forEach((r) => {
      const len = runText(r).length;
      if (acc >= n) {
        if (!removedRPr && runText(r).trim() && wFirst(r, 'rPr')) removedRPr = wFirst(r, 'rPr').cloneNode(true);
        r.parentNode.removeChild(r);
      } else if (acc + len > n) {
        /* split inside this run: keep the first (n - acc) characters */
        let keep = n - acc;
        if (!removedRPr && wFirst(r, 'rPr')) removedRPr = plainRPr(wFirst(r, 'rPr'));
        Array.from(r.childNodes).forEach((k) => {
          if (k.nodeType !== 1 || k.namespaceURI !== W_NS || k.localName === 'rPr') return;
          const kLen = k.localName === 't' ? k.textContent.length : (/^(tab|br|cr|noBreakHyphen)$/.test(k.localName) ? 1 : 0);
          if (keep <= 0) { r.removeChild(k); return; }
          if (k.localName === 't' && kLen > keep) k.textContent = k.textContent.slice(0, keep);
          keep -= kLen;
        });
      }
      acc += len;
    });
    return removedRPr;
  }

  /* Word draws the bullet itself: numbering on the paragraph, or a bullet/number list style. */
  const hasNumbering = (p) => {
    const pr = wFirst(p, 'pPr');
    if (!pr) return false;
    if (wFirst(pr, 'numPr')) return true;
    const st = wFirst(pr, 'pStyle');
    return Boolean(st && /bullet|number/i.test(st.getAttributeNS(W_NS, 'val') || ''));
  };

  /* A fresh paragraph with the paragraph look of tpl and one run of text. */
  function freshPara(doc, tpl, text, rPr, dropNumbering) {
    const p = wEl(doc, 'p');
    const pPr = tpl ? wFirst(tpl, 'pPr') : null;
    if (pPr) {
      const c = pPr.cloneNode(true);
      if (dropNumbering) wKids(c, 'numPr').forEach((k) => c.removeChild(k));
      p.appendChild(c);
    }
    if (text) p.appendChild(makeRun(doc, text, rPr));
    return p;
  }

  function cloneParaClean(p) {
    const c = p.cloneNode(true);
    ['paraId', 'textId'].forEach((a) => {
      Array.from(c.attributes).filter((x) => x.localName === a).forEach((x) => c.removeAttributeNode(x));
    });
    return c;
  }

  /* One new line of text, shaped like the template paragraph tpl. */
  function lineToPara(doc, tpl, line, ctx) {
    const tplText = paraText(tpl);
    const bare = hasNumbering(tpl) ? line.replace(BULLET_RE, '') : line;
    /* unchanged line: keep the paragraph exactly */
    if (norm(tplText) === norm(bare) && tplText.trim()) return cloneParaClean(tpl);
    /* same label ("Duration:", "Grade:"): keep the label as it is, replace what follows */
    const lab = labelOf(tplText);
    if (lab && norm(line).startsWith(norm(lab))) {
      const p = cloneParaClean(tpl);
      const at = paraText(p).indexOf(lab) + lab.length;
      const rest = line.replace(/^\s+/, '').slice(lab.length).trim();
      const rPr = cutParagraphAfter(p, at) || plainRPr(firstTextRPr(tpl));
      if (rest) p.appendChild(makeRun(doc, ` ${rest}`, rPr));
      return p;
    }
    const bullet = BULLET_RE.test(line);
    if (bullet && ctx.numbered) {
      return freshPara(doc, ctx.numbered, line.replace(BULLET_RE, ''), firstTextRPr(ctx.numbered) || ctx.rPr, false);
    }
    let base = tpl;
    let drop = false;
    /* only take the list away when the AI marks its bullets and this line has none */
    if (!bullet && hasNumbering(tpl) && ctx.marked) {
      base = ctx.plain || tpl;
      drop = !ctx.plain;
    }
    const rPr = (lab ? plainRPr(firstTextRPr(base)) : firstTextRPr(base)) || ctx.rPr;
    return freshPara(doc, base, line, rPr, drop);
  }

  function writeDocxCell(doc, cell, value) {
    const paras = cell.paras;
    if (!paras.length) return;
    const parent = paras[0].parentNode;
    const lines = String(value).replace(/\r/g, '').replace(/\n+$/, '').split('\n');
    const ctx = {
      numbered: paras.find(hasNumbering) || null,
      plain: paras.slice(1).find((p) => !hasNumbering(p) && paraText(p).trim()) || null,
      rPr: plainRPr(paras.map(firstTextRPr).find(Boolean) || null),
      marked: lines.some((l) => BULLET_RE.test(l)),
    };
    const fresh = lines.map((line, i) => {
      const tpl = paras[Math.min(i, paras.length - 1)];
      if (!line.trim()) return freshPara(doc, tpl, '', null, hasNumbering(tpl));
      return lineToPara(doc, tpl, line, ctx);
    });
    if (!fresh.length) fresh.push(freshPara(doc, paras[0], '', null, true));
    fresh.forEach((p) => parent.insertBefore(p, paras[0]));
    paras.forEach((p) => parent.removeChild(p));
  }

  async function fillDocx(bytes, values) {
    const { zip, doc, xml } = await openDocx(bytes);
    const layout = docxLayout(doc);
    let changed = 0;
    layout.cells.forEach((cell) => {
      if (values[cell.id] == null || norm(values[cell.id]) === norm(cell.text)) return;
      writeDocxCell(doc, cell, values[cell.id]);
      changed += 1;
    });
    let out = new XMLSerializer().serializeToString(doc);
    if (!/^<\?xml/.test(out)) {
      const decl = /^<\?xml[^>]*\?>/.exec(xml);
      out = `${decl ? decl[0] : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'}\r\n${out}`;
    }
    zip.file('word/document.xml', out);
    const blob = await zip.generateAsync({ type: 'blob', mimeType: DOCX_MIME, compression: 'DEFLATE' });
    return { blob, changed, overflow: [] };
  }

  /* ---------------- .pdf: find the table cells ---------------- */
  const mul = (m, n) => [
    m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
  ];
  const apply = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

  /* Every straight border line on a page: thin filled boxes (how Word draws borders) and stroked lines. */
  function pageSegments(opList, OPS) {
    const H = [];
    const V = [];
    let ctm = [1, 0, 0, 1, 0, 0];
    const stack = [];
    let fill = [0, 0, 0];
    let rects = [];
    let lines = [];
    const isWhite = (c) => c && c[0] > 240 && c[1] > 240 && c[2] > 240;
    const addSeg = (x0, y0, x1, y1) => {
      if (Math.abs(y0 - y1) < 0.8 && Math.abs(x1 - x0) > 0.5) H.push({ y: (y0 + y1) / 2, a: Math.min(x0, x1), b: Math.max(x0, x1) });
      else if (Math.abs(x0 - x1) < 0.8 && Math.abs(y1 - y0) > 0.5) V.push({ x: (x0 + x1) / 2, a: Math.min(y0, y1), b: Math.max(y0, y1) });
    };
    const box = (x, y, w, h) => {
      const pts = [apply(ctm, x, y), apply(ctm, x + w, y), apply(ctm, x, y + h), apply(ctm, x + w, y + h)];
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    const paintFill = () => {
      if (isWhite(fill)) return;
      rects.forEach((r) => {
        const w = r.x1 - r.x0;
        const h = r.y1 - r.y0;
        if (Math.min(w, h) > 3) return;
        if (w >= h) H.push({ y: (r.y0 + r.y1) / 2, a: r.x0, b: r.x1 });
        else V.push({ x: (r.x0 + r.x1) / 2, a: r.y0, b: r.y1 });
      });
    };
    const paintStroke = () => {
      rects.forEach((r) => {
        addSeg(r.x0, r.y0, r.x1, r.y0); addSeg(r.x0, r.y1, r.x1, r.y1);
        addSeg(r.x0, r.y0, r.x0, r.y1); addSeg(r.x1, r.y0, r.x1, r.y1);
      });
      lines.forEach((l) => addSeg(l[0], l[1], l[2], l[3]));
    };

    for (let i = 0; i < opList.fnArray.length; i += 1) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];
      switch (fn) {
        case OPS.save: stack.push({ ctm, fill }); break;
        case OPS.restore: { const s = stack.pop(); if (s) { ctm = s.ctm; fill = s.fill; } break; }
        case OPS.transform: ctm = mul(ctm, args); break;
        case OPS.paintFormXObjectBegin: stack.push({ ctm, fill }); if (args && args[0]) ctm = mul(ctm, args[0]); break;
        case OPS.paintFormXObjectEnd: { const s = stack.pop(); if (s) { ctm = s.ctm; fill = s.fill; } break; }
        case OPS.setFillRGBColor: fill = Array.from(args || [0, 0, 0]); break;
        case OPS.constructPath: {
          const [ops, coords] = args;
          let k = 0;
          let cur = null;
          let start = null;
          ops.forEach((op) => {
            if (op === OPS.rectangle) {
              rects.push(box(coords[k], coords[k + 1], coords[k + 2], coords[k + 3]));
              k += 4;
            } else if (op === OPS.moveTo) {
              cur = apply(ctm, coords[k], coords[k + 1]); start = cur; k += 2;
            } else if (op === OPS.lineTo) {
              const nxt = apply(ctm, coords[k], coords[k + 1]);
              if (cur) lines.push([cur[0], cur[1], nxt[0], nxt[1]]);
              cur = nxt; k += 2;
            } else if (op === OPS.curveTo) { k += 6; cur = null; }
            else if (op === OPS.curveTo2 || op === OPS.curveTo3) { k += 4; cur = null; }
            else if (op === OPS.closePath) {
              if (cur && start) lines.push([cur[0], cur[1], start[0], start[1]]);
              cur = start;
            }
          });
          break;
        }
        case OPS.fill: case OPS.eoFill:
          paintFill(); rects = []; lines = []; break;
        case OPS.stroke: case OPS.closeStroke:
          paintStroke(); rects = []; lines = []; break;
        case OPS.fillStroke: case OPS.eoFillStroke: case OPS.closeFillStroke: case OPS.closeEOFillStroke:
          paintFill(); paintStroke(); rects = []; lines = []; break;
        case OPS.endPath:
          rects = []; lines = []; break;
        default: break;
      }
    }
    return { H, V };
  }

  function cluster(values, tol) {
    const sorted = values.slice().sort((a, b) => a - b);
    const groups = [];
    sorted.forEach((v) => {
      const g = groups[groups.length - 1];
      if (g && v - g.max <= tol) { g.sum += v; g.n += 1; g.max = v; } else groups.push({ sum: v, n: 1, max: v });
    });
    return groups.map((g) => g.sum / g.n);
  }

  /* Table cells from border lines: a grid of every border position, joined where no border separates. */
  function cellBoxes({ H, V }) {
    const TOL = 1.6;
    const ys = cluster(H.map((s) => s.y), TOL).sort((a, b) => b - a); /* top first */
    const xs = cluster(V.map((s) => s.x), TOL);
    if (ys.length < 2 || xs.length < 2) return [];
    const onLine = (segs, key, at) => segs.filter((s) => Math.abs(s[key] - at) <= TOL + 0.6);
    const hAt = ys.map((y) => onLine(H, 'y', y));
    const vAt = xs.map((x) => onLine(V, 'x', x));
    const covered = (segs, a, b) => {
      if (b - a <= 0) return true;
      const parts = segs.map((s) => [Math.max(a, s.a - 1), Math.min(b, s.b + 1)]).filter((p) => p[1] > p[0]).sort((p, q) => p[0] - q[0]);
      let total = 0;
      let end = a;
      parts.forEach(([s, e]) => { if (e > end) { total += e - Math.max(s, end); end = e; } });
      return total >= (b - a) * 0.85;
    };
    const R = ys.length - 1;
    const C = xs.length - 1;
    const parent = Array.from({ length: R * C }, (_, i) => i);
    const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
    const join = (a, b) => { parent[find(a)] = find(b); };
    for (let i = 0; i < R; i += 1) {
      for (let j = 0; j < C; j += 1) {
        if (j + 1 < C && !covered(vAt[j + 1], ys[i + 1], ys[i])) join(i * C + j, i * C + j + 1);
        if (i + 1 < R && !covered(hAt[i + 1], xs[j], xs[j + 1])) join(i * C + j, (i + 1) * C + j);
      }
    }
    const groups = {};
    for (let i = 0; i < R; i += 1) {
      for (let j = 0; j < C; j += 1) {
        const g = find(i * C + j);
        (groups[g] = groups[g] || []).push([i, j]);
      }
    }
    const out = [];
    Object.values(groups).forEach((units) => {
      const i0 = Math.min(...units.map((u) => u[0]));
      const i1 = Math.max(...units.map((u) => u[0]));
      const j0 = Math.min(...units.map((u) => u[1]));
      const j1 = Math.max(...units.map((u) => u[1]));
      if (units.length !== (i1 - i0 + 1) * (j1 - j0 + 1)) return; /* not a rectangle: outside any table */
      const b = { t: ys[i0], b: ys[i1 + 1], l: xs[j0], r: xs[j1 + 1] };
      if (b.r - b.l < 10 || b.t - b.b < 7) return;
      if (!covered(hAt[i0], b.l, b.r) || !covered(hAt[i1 + 1], b.l, b.r)) return;
      if (!covered(vAt[j0], b.b, b.t) || !covered(vAt[j1 + 1], b.b, b.t)) return;
      out.push(b);
    });
    return out;
  }

  function fontFacts(page, item) {
    let name = '';
    try {
      if (page.commonObjs.has(item.fontName)) name = page.commonObjs.get(item.fontName).name || '';
    } catch (err) { /* font not loaded: fall back to the style name */ }
    if (!name && item.fontName) name = item.fontName;
    return {
      bold: /bold|black|heavy|semibold/i.test(name),
      serif: /times|serif|georgia|cambria|garamond|book ?antiqua|palatino|minion/i.test(name) && !/sans/i.test(name),
    };
  }

  /* Visual lines of a cell, then paragraphs (wrapped lines joined back together). */
  function cellLines(items) {
    const sorted = items.slice().sort((a, b) => b.y - a.y || a.x - b.x);
    const lines = [];
    sorted.forEach((it) => {
      const line = lines.find((l) => Math.abs(l.y - it.y) <= Math.min(l.size, it.size) * 0.45);
      if (line) { line.items.push(it); line.size = Math.max(line.size, it.size); } else lines.push({ y: it.y, size: it.size, items: [it] });
    });
    lines.sort((a, b) => b.y - a.y);
    lines.forEach((l) => {
      l.items.sort((a, b) => a.x - b.x);
      let s = '';
      let lastEnd = null;
      l.items.forEach((it) => {
        if (lastEnd !== null && it.x - lastEnd > it.size * 0.18 && !/\s$/.test(s) && !/^\s/.test(it.str)) s += ' ';
        s += it.str;
        lastEnd = it.x + it.w;
      });
      l.text = s.replace(/\s+/g, ' ').trim();
      l.x0 = l.items[0].x;
      l.x1 = lastEnd;
    });
    return lines.filter((l) => l.text);
  }

  function linesToParas(lines, box) {
    const paras = [];
    const width = box.r - box.l;
    lines.forEach((l, i) => {
      const prev = lines[i - 1];
      const startNew = !prev
        || BULLET_RE.test(l.text)
        || /:$/.test(prev.text)
        || prev.x1 < box.l + width * 0.62
        || prev.y - l.y > prev.size * 1.9;
      if (startNew) paras.push({ text: l.text, from: i, to: i });
      else { const p = paras[paras.length - 1]; p.text = `${p.text} ${l.text}`.replace(/(\S)- (\S)/, '$1-$2'); p.to = i; }
    });
    return paras;
  }

  async function pdfLayout(bytes) {
    await loadScript(LIBS.pdfjs);
    const lib = window.pdfjsLib;
    lib.GlobalWorkerOptions.workerSrc = LIBS.pdfWorker;
    const pdf = await lib.getDocument({ data: new Uint8Array(bytes.slice(0)) }).promise;
    const cells = [];
    let textFound = 0;
    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const ops = await page.getOperatorList();
      const tc = await page.getTextContent();
      const boxes = cellBoxes(pageSegments(ops, lib.OPS));
      const items = tc.items.filter((it) => it.str && it.str.trim()).map((it) => {
        const size = Math.hypot(it.transform[2], it.transform[3]) || it.height || 10;
        return Object.assign({ str: it.str, x: it.transform[4], y: it.transform[5], w: it.width, size }, fontFacts(page, it));
      });
      textFound += items.length;
      const inBox = boxes.map(() => []);
      items.forEach((it) => {
        const cx = it.x + Math.min(it.w, it.size) / 2;
        const cy = it.y + it.size * 0.3;
        const k = boxes.findIndex((b) => cx > b.l && cx < b.r && cy > b.b && cy < b.t);
        if (k > -1) inBox[k].push(it);
      });
      /* rows and columns in reading order */
      const order = boxes.map((b, k) => ({ b, k })).sort((a, c) => (c.b.t - a.b.t) || (a.b.l - c.b.l));
      const rowTops = cluster(boxes.map((b) => b.t), 2).sort((a, c) => c - a);
      order.forEach(({ b, k }) => {
        const row = rowTops.findIndex((t) => Math.abs(t - b.t) <= 2) + 1;
        const sameRow = order.filter((o) => Math.abs(o.b.t - b.t) <= 2).map((o) => o.b.l).sort((a, c) => a - c);
        const col = sameRow.indexOf(b.l) + 1;
        const lines = cellLines(inBox[k]);
        const paras = linesToParas(lines, b);
        const text = paras.map((x) => x.text).join('\n');
        const sizes = inBox[k].map((it) => it.size).sort((a, c) => a - c);
        const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter((g) => g > 0).sort((a, c) => a - c);
        cells.push({
          id: `P${p}.R${row}.C${col}`, page: p - 1, row, col, span: 1, box: b, lines, paras, text,
          label: labelOf(text.split('\n')[0]), inTable: true,
          size: sizes.length ? sizes[Math.floor(sizes.length / 2)] : 0,
          lead: gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0,
          serif: inBox[k].some((it) => it.serif) && !inBox[k].some((it) => !it.serif),
          padL: lines.length ? Math.min(...lines.map((l) => l.x0)) - b.l : 0,
        });
      });
    }
    pdf.destroy();
    if (!cells.length) {
      throw new Error(textFound
        ? 'No table was found in this PDF, so it cannot be filled in place. Upload the Word (.docx) version of the plan instead.'
        : 'This PDF has no text to read (it looks scanned). Upload the Word (.docx) version of the plan instead.');
    }
    const all = cells.map((c) => c.size).filter(Boolean).sort((a, c) => a - c);
    return { kind: 'pdf', cells, bodySize: all.length ? all[Math.floor(all.length / 2)] : 9 };
  }

  /* ---------------- .pdf: write the new words into the same boxes ---------------- */
  const FONT_URLS = {
    sans: 'https://cdn.jsdelivr.net/npm/@expo-google-fonts/arimo@0.2.3/Arimo_400Regular.ttf',
    serif: 'https://cdn.jsdelivr.net/npm/@expo-google-fonts/tinos@0.2.3/Tinos_400Regular.ttf',
  };
  const fontBytes = {};
  function loadFontBytes(kind) {
    if (!fontBytes[kind]) {
      fontBytes[kind] = fetch(FONT_URLS[kind]).then((r) => {
        if (!r.ok) throw new Error('font');
        return r.arrayBuffer();
      }).catch((err) => { delete fontBytes[kind]; throw err; });
    }
    return fontBytes[kind];
  }

  /* Only for the built-in PDF fonts, which know Western letters only. */
  const toWinAnsi = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\x20-\x7E -ÿ–—‘’“”•…€]/g, '?');

  function wrapText(font, size, text, firstWidth, width) {
    const out = [];
    const words = String(text).split(/\s+/).filter(Boolean);
    let line = '';
    let max = firstWidth;
    const wide = (s) => font.widthOfTextAtSize(s, size);
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (wide(next) <= max || !line) {
        line = next;
        /* a single word wider than the box: break it */
        while (wide(line) > max && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && wide(line.slice(0, cut)) > max) cut -= 1;
          out.push(line.slice(0, cut));
          line = line.slice(cut);
          max = width;
        }
      } else {
        out.push(line);
        line = word;
        max = width;
      }
    });
    if (line || !out.length) out.push(line);
    return out;
  }

  /* Plan how the new text sits in a cell at one font size. */
  function planCell(font, size, lead, cell, start, paras) {
    const rows = [];
    let y = start.y;
    let first = true;
    paras.forEach((para) => {
      const bullet = BULLET_RE.exec(para);
      const hang = bullet ? font.widthOfTextAtSize(bullet[0], size) : 0;
      const x0 = first ? start.x : start.left;
      const firstW = start.right - x0;
      const restW = start.right - start.left - hang;
      const wrapped = para.trim() ? wrapText(font, size, para.trim(), firstW, restW) : [''];
      wrapped.forEach((t, i) => {
        rows.push({ x: i === 0 ? x0 : start.left + hang, y, t });
        y -= lead;
      });
      first = false;
    });
    const lastY = rows.length ? rows[rows.length - 1].y : start.y;
    return { rows, fits: lastY - size * 0.25 >= cell.box.b + 1 };
  }

  async function fillPdf(bytes, values) {
    const layout = await pdfLayout(bytes);
    await loadScript(LIBS.pdflib);
    const PL = window.PDFLib;
    const pdfDoc = await PL.PDFDocument.load(bytes.slice(0), { ignoreEncryption: true });
    const fonts = {};
    const getFont = async (serif) => {
      const kind = serif ? 'serif' : 'sans';
      if (!fonts[kind]) {
        try {
          await loadScript(LIBS.fontkit);
          pdfDoc.registerFontkit(window.fontkit);
          fonts[kind] = { font: await pdfDoc.embedFont(await loadFontBytes(kind), { subset: true }), plain: false };
        } catch (err) {
          fonts[kind] = { font: await pdfDoc.embedFont(serif ? PL.StandardFonts.TimesRoman : PL.StandardFonts.Helvetica), plain: true };
        }
      }
      return fonts[kind];
    };

    const pages = pdfDoc.getPages();
    const overflow = [];
    let changed = 0;
    for (const cell of layout.cells) {
      const value = values[cell.id];
      if (value == null || norm(value) === norm(cell.text)) continue;
      const page = pages[cell.page];
      if (!page) continue;
      const { font, plain } = await getFont(cell.serif);
      let newParas = String(value).replace(/\r/g, '').replace(/\n+$/, '').split('\n');
      if (plain) newParas = newParas.map(toWinAnsi);

      /* keep leading paragraphs that did not change (row headings, labels on their own line) */
      let k = 0;
      while (k < cell.paras.length && k < newParas.length && norm(cell.paras[k].text) === norm(newParas[k])) k += 1;
      const b = cell.box;
      const inset = 1.4;
      const size0 = cell.size || layout.bodySize || 9;
      const lead0 = cell.lead && cell.lead >= size0 * 0.95 && cell.lead <= size0 * 1.8 ? cell.lead : size0 * 1.2;
      const padL = Math.min(Math.max(cell.padL || 5, 2), 9);
      const left = b.l + padL;
      const right = b.r - padL;
      let clearFrom = b.t - inset; /* y below which everything is cleared */
      let labelLine = null; /* { y, x } keep the label, clear the rest of that line */
      let start = { x: left, left, right, y: b.t - inset - size0 * 1.05 };

      if (k > 0) {
        const lastKept = cell.lines[cell.paras[k - 1].to];
        clearFrom = lastKept.y - lastKept.size * 0.3;
        start.y = lastKept.y - lead0;
      }
      const restParas = newParas.slice(k);
      const origPara = cell.paras[k];
      if (origPara && restParas.length) {
        const line = cell.lines[origPara.from];
        const lab = labelOf(line.text);
        if (lab && norm(restParas[0]).startsWith(norm(lab))) {
          /* find where the label ends on the page */
          let acc = '';
          let endX = null;
          for (const it of line.items) {
            const before = acc.length;
            acc += (acc && !/\s$/.test(acc) && !/^\s/.test(it.str) ? ' ' : '') + it.str;
            const at = acc.indexOf(':', Math.max(0, lab.length - 2));
            if (at > -1 && endX === null && norm(acc).length >= norm(lab).length) {
              const inItem = Math.max(0, at + 1 - before);
              endX = it.x + it.w * Math.min(1, inItem / Math.max(1, it.str.length));
            }
          }
          if (endX !== null) {
            labelLine = { y: line.y, size: line.size, x: endX };
            clearFrom = line.y - line.size * 0.3;
            const rest = restParas[0].replace(/^\s+/, '').slice(lab.length).trim();
            const hadValueOnLine = line.text.length > lab.length + 1;
            const space = font.widthOfTextAtSize(' ', size0);
            const fitsInline = rest && font.widthOfTextAtSize(rest, size0) <= right - endX - space;
            if (rest && (hadValueOnLine || fitsInline)) {
              restParas[0] = rest;
              start = { x: endX + space, left, right, y: line.y };
            } else {
              restParas[0] = rest;
              if (!rest) restParas.shift();
              start = { x: left, left, right, y: line.y - lead0 };
            }
          }
        }
      }

      /* find a size that fits */
      let size = size0;
      let plan = null;
      for (; size >= 5; size -= 0.25) {
        const scale = size / size0;
        const s = Object.assign({}, start);
        if (!labelLine && k === 0) s.y = b.t - inset - size * 1.05;
        else if (!labelLine) s.y = clearFrom + (start.y - clearFrom) * scale;
        else if (s.y !== labelLine.y) s.y = labelLine.y - lead0 * scale;
        if (labelLine && s.y === labelLine.y) {
          s.x = labelLine.x + font.widthOfTextAtSize(' ', size);
          if (font.widthOfTextAtSize(restParas[0] || '', size) > right - s.x && size < size0) { s.x = left; s.y = labelLine.y - lead0 * scale; }
        }
        plan = planCell(font, size, lead0 * scale, cell, s, restParas);
        if (plan.fits) break;
      }
      if (!plan.fits) {
        size = 5;
        const lastOk = plan.rows.filter((r) => r.y - size * 0.25 >= b.b + 1);
        if (lastOk.length) lastOk[lastOk.length - 1].t = `${lastOk[lastOk.length - 1].t.replace(/\s*\S{0,12}$/, '')}…`;
        plan.rows = lastOk;
        overflow.push(cell.id);
      }

      /* cover the old words */
      const white = PL.rgb(1, 1, 1);
      if (labelLine) {
        const top = Math.min(b.t - inset, labelLine.y + labelLine.size * 0.85);
        page.drawRectangle({ x: labelLine.x + 0.3, y: clearFrom, width: Math.max(0, b.r - inset - labelLine.x - 0.3), height: Math.max(0, top - clearFrom), color: white });
      }
      if (clearFrom > b.b + inset) {
        page.drawRectangle({ x: b.l + inset, y: b.b + inset, width: b.r - b.l - inset * 2, height: clearFrom - b.b - inset, color: white });
      }
      plan.rows.forEach((r) => {
        if (r.t) page.drawText(r.t, { x: r.x, y: r.y, size, font, color: PL.rgb(0, 0, 0) });
      });
      changed += 1;
    }
    const out = await pdfDoc.save();
    return { blob: new Blob([out], { type: 'application/pdf' }), changed, overflow };
  }

  /* ---------------- reading a model file into cells ---------------- */
  async function templateLayout(rec) {
    if (rec.kind === 'docx') {
      const { doc } = await openDocx(rec.bytes);
      const layout = docxLayout(doc);
      if (!layout.cells.some((c) => c.inTable) && layout.cells.length < 2) throw new Error('No tables or headings were found in this Word file.');
      return layout;
    }
    return pdfLayout(rec.bytes);
  }

  async function templateRecord(modelId) {
    const rec = await getTemplateFile(modelId);
    if (!rec || !rec.bytes) throw new Error('The original file of this model plan is not kept in this browser. Upload the model plan file again (sidebar → Model plans).');
    return rec;
  }

  /* ---------------- asking the AI ---------------- */
  function cellRoom(layout, cell) {
    if (layout.kind !== 'pdf') return '';
    const size = cell.size || layout.bodySize || 9;
    const perLine = Math.max(4, Math.floor((cell.box.r - cell.box.l - 8) / (size * 0.5)));
    const lines = Math.max(1, Math.floor((cell.box.t - cell.box.b - 2) / (size * 1.2)));
    return ` (fits about ${perLine * lines} characters)`;
  }

  function formText(layout) {
    const out = [];
    let lastGroup = null;
    layout.cells.forEach((c) => {
      const group = layout.kind === 'pdf' ? `Page ${c.page + 1}` : (c.inTable ? `Table ${c.table}` : 'Text outside tables');
      if (group !== lastGroup) { out.push('', `=== ${group} ===`); lastGroup = group; }
      const span = c.span > 1 ? ` (spans ${c.span} columns)` : '';
      const shown = c.aiText || c.text;
      const body = shown.trim() ? shown.split('\n').map((l, i) => (i ? `    ${l}` : l)).join('\n') : '(empty)';
      out.push(`[${c.id}]${span}${cellRoom(layout, c)} ${body}`);
    });
    return out.join('\n').trim();
  }

  function fillPrompt(layout, o) {
    const ch = o.chapterId ? CHAPTER_INDEX[o.chapterId] : null;
    const topic = String(o.topic || '').trim() || (ch ? ch.title : 'the topic');
    return `You are an experienced Indian school teacher. You are filling in your school's lesson plan form for a new lesson.

The new lesson:
Grade: ${o.grade}
Subject: Social Science
${ch ? `NCERT chapter: Chapter ${ch.no} — ${ch.title}\n` : ''}Topic: ${topic}
Lesson length: ${o.length} minutes
${o.date ? `Date: ${o.date}\n` : ''}${o.notes ? `The teacher's notes: ${o.notes}\n` : ''}
Below is the form, read from the school's own file. Each cell or line has an id in square brackets, then its current text. The form may be empty, or it may still hold an old lesson on another topic. Every part that belongs to a lesson must now describe the new lesson.

----- FORM -----
${formText(layout)}
----- END OF FORM -----

Answer with one JSON object and nothing else, in this shape:
{"cells": {"<id>": "<the full new text of that cell>", "...": "..."}}

Rules:
- Include every cell whose text must change for the new lesson, and no other cells. Leave out titles, column headings, printed instructions, footers, copyright lines and the list of reflection prompts.
- Give the full new text of each cell you include. When a cell starts with a label (words ending with a colon, like "Grade:", "Topic:" or "Learning Objectives:"), start your text with exactly the same label, then the new content.
- When a row heading holds a name and a time (like "Exploration" then "Duration: 10 mins"), keep the name line exactly and change only the time if needed. All the times in the form must add up to ${o.length} minutes.
- Fill the empty cells that a teacher would fill for this lesson, using the row and column headings around them to know what goes there.
- Keep the style of the form: the same kind of content, the same bullets or numbering, and about the same length in each cell as the old lesson had. Never go over a cell's "fits about" limit.
- Cells for teacher reflection or learner reflection that are written after the lesson is taught: leave them out unless they are empty and the form shows a prompt for them.
- Use "\\n" for a new line inside a cell, and "• " to start a bullet where the form uses bullets.
- Plain text only, no markdown. Simple, clear English for an Indian classroom using NCERT textbooks.`;
  }

  function parseCells(text, layout) {
    let s = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
    const a = s.indexOf('{');
    const z = s.lastIndexOf('}');
    if (a < 0 || z < a) throw new Error('The AI did not answer in the expected shape. Try again.');
    s = s.slice(a, z + 1);
    let data;
    try {
      data = JSON.parse(s);
    } catch (err) {
      throw new Error('The AI answer could not be read. Try again.');
    }
    const cells = data && typeof data.cells === 'object' && data.cells ? data.cells : data;
    const known = new Set(layout.cells.map((c) => c.id));
    const out = {};
    Object.keys(cells || {}).forEach((id) => {
      const v = cells[id];
      if (known.has(id) && (typeof v === 'string' || typeof v === 'number')) out[id] = String(v).replace(/\r/g, '');
    });
    return out;
  }

  /* A short caption for a cell: its label, or its row heading and column heading. */
  function cellCaption(layout, cell) {
    if (cell.label) return cell.label.replace(/:$/, '');
    const rowHead = layout.cells.find((c) => c !== cell && c.inTable && c.table === cell.table && c.page === cell.page
      && c.row === cell.row && c.col === 1 && c.text.trim());
    const head = rowHead ? rowHead.text.split('\n')[0].replace(/\*+$/, '') : '';
    const first = cell.text.split('\n')[0].slice(0, 40);
    return head ? `${head} · column ${cell.col}` : (first || `Row ${cell.row}, column ${cell.col}`);
  }

  /* Plain text of the filled form: used for the planner's own fields and the plain document. */
  function filledText(layout, values) {
    return layout.cells
      .filter((c) => values[c.id] != null)
      .map((c) => {
        const v = values[c.id].trim();
        if (c.label) return v.replace(new RegExp(`^${c.label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*`), `${c.label}\n`);
        return `${cellCaption(layout, c)}:\n${v}`;
      })
      .join('\n\n');
  }

  async function aiFillTemplate(o, model, onNote) {
    const rec = await templateRecord(model.id);
    if (onNote) onNote(`Reading “${rec.name}”…`);
    const layout = await templateLayout(rec);
    if (onNote) onNote(`Found ${layout.cells.length} parts in your form. The AI is filling them in…`);
    const answer = await askAI(fillPrompt(layout, o), onNote);
    const values = parseCells(answer, layout);
    /* drop cells the AI sent back unchanged */
    layout.cells.forEach((c) => { if (values[c.id] != null && norm(values[c.id]) === norm(c.aiText || c.text)) delete values[c.id]; });
    if (!Object.keys(values).length) throw new Error('The AI did not fill any part of the form. Try again.');
    const captions = {};
    Object.keys(values).forEach((id) => { captions[id] = cellCaption(layout, layout.cells.find((c) => c.id === id)); });
    const order = layout.cells.map((c) => c.id).filter((id) => values[id] != null);
    return {
      fill: { modelId: model.id, modelName: model.name, file: rec.name, kind: rec.kind, cells: values, captions, order },
      text: filledText(layout, values),
    };
  }

  async function buildFilledFile(fill) {
    const rec = await templateRecord(fill.modelId);
    return rec.kind === 'docx' ? fillDocx(rec.bytes, fill.cells) : fillPdf(rec.bytes, fill.cells);
  }

  const filledName = (fill, title) => {
    const base = String(fill.file || 'lesson plan').replace(/\.[^.]+$/, '');
    return `${fileNameOf(`${base} - ${title || 'filled'}`)}.${fill.kind === 'pdf' ? 'pdf' : 'docx'}`;
  };

  /* ---------------- the "filled form" dialog ---------------- */
  const fillModal = $('#fillModal');
  let fillTarget = null; /* { fill, title, save(fill) } */

  function paintFill() {
    const { fill } = fillTarget;
    $('#fillSub').textContent = `${fill.file} — ${fill.kind === 'pdf' ? 'PDF' : 'Word'} file from “${fill.modelName || 'model plan'}”`;
    const ids = (fill.order || Object.keys(fill.cells)).filter((id) => fill.cells[id] != null);
    $('#fillCells').innerHTML = ids.map((id) => {
      const rows = Math.min(10, Math.max(2, String(fill.cells[id]).split('\n').length + 1));
      return `<label class="fill-cell">
        <span class="lbl">${esc((fill.captions && fill.captions[id]) || id)} <span class="fill-id">${esc(id)}</span></span>
        <textarea data-cell="${esc(id)}" rows="${rows}">${esc(fill.cells[id])}</textarea>
      </label>`;
    }).join('') || '<p class="hint">Nothing was filled.</p>';
    $('#fillPreview').hidden = fill.kind !== 'pdf';
    $('#fillNote').textContent = fill.kind === 'pdf'
      ? 'The PDF keeps your school’s page. Changed cells get the new words; long text is made smaller to fit the box.'
      : 'The Word file keeps your school’s tables, fonts and borders. Only the words in these cells change.';
  }

  function readFillEdits() {
    if (!fillTarget) return null;
    document.querySelectorAll('#fillCells [data-cell]').forEach((t) => { fillTarget.fill.cells[t.dataset.cell] = t.value; });
    return fillTarget.fill;
  }

  function openFillDialog(fill, title, save) {
    fillTarget = { fill: JSON.parse(JSON.stringify(fill)), title, save };
    paintFill();
    fillModal.showModal();
  }

  async function makeFilled(btn, job) {
    const fill = readFillEdits();
    if (!fill) return;
    const label = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Making the file…';
    try {
      const res = await buildFilledFile(fill);
      job(res);
      $('#fillNote').textContent = res.overflow.length
        ? `Done. ${res.overflow.length} cell(s) had more words than fit: ${res.overflow.join(', ')}. Shorten those cells and download again.`
        : `Done. ${res.changed} part(s) of your form were filled.`;
    } catch (err) {
      alert(`The file could not be made.\n\n${err.message}`);
    }
    btn.disabled = false;
    btn.textContent = label;
  }

  /* closing the dialog keeps the edits */
  fillModal.addEventListener('close', () => {
    const fill = readFillEdits();
    if (fill && fillTarget.save) fillTarget.save(fill);
  });

  $('#fillDownload').addEventListener('click', (e) => makeFilled(e.currentTarget, (res) => {
    downloadBlob(res.blob, filledName(fillTarget.fill, fillTarget.title));
  }));

  $('#fillPreview').addEventListener('click', (e) => {
    const win = window.open('', '_blank');
    makeFilled(e.currentTarget, (res) => {
      const url = URL.createObjectURL(res.blob);
      if (win) win.location.href = url; else downloadBlob(res.blob, filledName(fillTarget.fill, fillTarget.title));
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    });
  });

  $('#fillSave').addEventListener('click', () => {
    const fill = readFillEdits();
    if (fill && fillTarget.save) fillTarget.save(fill);
    const btn = $('#fillSave');
    btn.textContent = 'Saved';
    setTimeout(() => { btn.textContent = 'Save changes'; }, 1400);
  });

  /* From a saved lesson: open its filled form. */
  function openLessonFill(id) {
    const item = state.lessons.find((x) => x.id === id);
    if (!item || !item.fill) return;
    openFillDialog(item.fill, item.topic, (fill) => {
      const it = state.lessons.find((x) => x.id === id);
      if (!it) return;
      it.fill = JSON.parse(JSON.stringify(fill));
      persist();
    });
  }

  /* ---------------- backup: carry the model files too ---------------- */
  const toB64 = (buf) => {
    const bytes = new Uint8Array(buf);
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
  const fromB64 = (b64) => {
    const s = atob(b64);
    const bytes = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i += 1) bytes[i] = s.charCodeAt(i);
    return bytes.buffer;
  };

  async function templateFilesForBackup() {
    const out = {};
    try {
      const ids = await allTemplateIds();
      for (const id of ids) {
        if (!state.models.some((m) => m.id === id)) continue;
        const rec = await getTemplateFile(id);
        if (rec && rec.bytes) out[id] = { name: rec.name, kind: rec.kind, data: toB64(rec.bytes) };
      }
    } catch (err) {
      console.warn('Model files were not added to the backup.', err);
    }
    return out;
  }

  async function restoreTemplateFiles(files) {
    const ids = Object.keys(files || {});
    for (const id of ids) {
      const f = files[id];
      if (f && f.data) await putTemplateFile(id, { name: f.name, kind: f.kind, bytes: fromB64(f.data) });
    }
  }
