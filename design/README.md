# Tenner redesign

The clickable design for the new Tenner. It isn't part of the website: nothing in `site/` uses it.

- `m.html`, `m.css`, `m.js`: the design itself (layout, look, behaviour)
- `titles.json`, `hero.json`: a snapshot of real chart titles, used as sample content
- `art/`: its pictures; `art-ids.json` is each one's address in the design canvas
- `build.py`: puts it together into `project/` (computer and phone); `node chk.js` then checks every page fills in
- `earlier/`: the first three ideas (Stage, Gallery, Tonight)
