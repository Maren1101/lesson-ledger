# Lesson Ledger — a teacher planner

A small planner for lesson plans, classes, tests and assignments, meetings and school events.
It also has a quick to-do list, a deadlines panel and a pin-up board for encouraging notes.

## Use it

Open `index.html` in a browser. There is no build step and no server needed.

## Host it

1. Upload these files to a GitHub repository.
2. In the repository: Settings > Pages > Source: *Deploy from a branch*, branch `main`, folder `/ (root)`.
3. GitHub gives you a public link in a minute or two.

## Notes

- All data is saved in the browser (localStorage, key `lessonLedger.v1`). Nothing leaves the device.
- Use **Export a backup** in the sidebar to save a JSON copy, and **Restore a backup** to load it.
- AI drafting uses the Google Gemini API. Add your own Google AI Studio key in **AI settings** (sidebar).
  The key is saved only in this browser and requests go straight from the browser to Google.
  Without a key, the planner writes a template draft instead.
- When Google says the AI is busy, the planner waits and tries again, then tries a backup AI model.
  If it still fails, it makes a template draft that you can edit, and keeps your work.
- Lesson plans and question papers can be edited on the site, then saved as a Word file or printed to PDF.
- NCERT chapter lists cover Social Science, Grades 6 to 8. Each chapter links to the NCERT PDF.
