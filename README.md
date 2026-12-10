# Lesson Ledger — a teacher planner

A small planner for lesson plans, classes, tests and assignments, meetings and school events.
It also has a quick to-do list, a deadlines panel and a pin-up board for encouraging notes.

## Use it

Open `index.html` in a browser. Keep the `js` folder next to it — the app needs those files.
There is no build step and no server needed.

The planner also runs as a website: https://maren1101.github.io/lesson-ledger/

## Host it yourself

1. Upload these files to a GitHub repository, with the `js` folder.
2. In the repository: Settings > Pages > Source: *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. GitHub gives you a public link in a minute or two.

## Notes

- All data is saved in the browser (localStorage, key `lessonLedger.v1`). Nothing leaves the device.
- Use **Export a backup** in the sidebar to save a JSON copy, and **Restore a backup** to load it.
- AI drafting uses Claude (Anthropic API). Add your own Claude API key from console.anthropic.com in **AI settings** (sidebar).
  The key is saved only in this browser and requests go straight from the browser to Anthropic.
  Without a key, the planner writes a template draft instead.
- When the AI is busy, the planner waits and tries again, then tries a backup AI model.
  If it still fails, it makes a template draft that you can edit, and keeps your work.
- Lesson plans and question papers can be edited on the site (with a print preview), then saved as a real Word file (.docx) or printed to PDF.
- Upload a **model lesson plan** or a **model question paper** as a Word (.docx), PDF or text file. The AI copies its headings, order and style.
  Scanned PDFs (photos of pages) have no text to read: paste the text instead.
- **Plan check**: a checklist, plus *Ask AI to check this plan* (a short review) and *Fill the empty parts with AI*.
- **Test builder**: subject, type of test (weekly class test … end term exam), total marks, a ready mark split
  (fully MCQ, fully theory, MCQ + theory, CBSE style, objective mix, …) that you can change section by section,
  difficulty, time allowed, NCERT chapters, and an optional answer key.
- NCERT chapter lists cover Social Science, Grades 6 to 8. Each chapter links to the NCERT PDF.
  For other subjects, type the chapters or topics.
- Reading Word/PDF files and making .docx files use small helper libraries loaded from cdn.jsdelivr.net the first time they are needed.
  Without internet, Download Word falls back to a Word-readable .doc file.

## The files

- `index.html` — the page and its dialogs
- `styles.css` — all the styling
- `js/01-core.js` — data, NCERT chapter lists, helpers, the template draft
- `js/02-views.js` — the dashboard and the list screens
- `js/03-form.js` — the edit form, the plan builder and AI settings
- `js/04-docs.js` — AI drafts, Word/PDF documents, the test paper builder
- `js/05-init.js` — clicks, backup, example data
