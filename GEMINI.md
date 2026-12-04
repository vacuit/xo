# xo Website Workspace Rules

Repository: `git@github.com:vacuit/xo.git` (static GitHub Pages site for Neixo at `https://vacuit.github.io/xo/`).

---

## 1. Architecture & Tech Stack

- Zero-build static site using vanilla HTML (`index.html`, `home.html`), modular CSS (`assets/css/`), and native ES modules (`assets/js/`).
- `commands.json` is generated from `neixo/print_help.py` and mirrored here.

---

## 2. Design System & UX Invariants

- **Aesthetic**: Silver Angelic & Celestial Obsidian (`assets/css/tokens.css`).
- **Performance & Accessibility**:
  - Maintain WCAG AA contrast across all text tokens.
  - Keep opaque/semi-opaque card surfaces (avoid per-card `backdrop-filter` scroll lag).
  - Respect `prefers-reduced-motion: reduce` across CSS and `home.js` canvas animations.
  - Derive command and category counts dynamically from `commands.json` (`hydrateStats`) rather than letting hardcoded counts drift.

---

## 3. Security & Data Sync

- **Safe DOM rendering**: Construct dynamic UI nodes using `el()` and text helpers from `assets/js/dom.js`; never inject unescaped command or query strings via `innerHTML`.
- **Cache busting**: Whenever `commands.json` updates, bump `DATA_VERSION` in `assets/js/config.js`. Whenever CSS/JS assets change, bump `ASSET_VERSION` in `assets/js/config.js` and the `?v=` query strings in `index.html`.

---

## 4. Verification Protocol

- Syntax-check every ES module after edits: `node --check assets/js/*.js`.
- Validate `commands.json` parses cleanly and contains expected categories/commands.
- Visually inspect responsive desktop/mobile layout and interactive states (command search, filters, modal, builder) in a browser before finalizing UI changes.
