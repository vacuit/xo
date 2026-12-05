<div align="center">
  <img src="icon.png" alt="xo" width="80" height="80">
  <h1>xo</h1>
  <p>Static showcase, command explorer, and embed builder for the <a href="https://github.com/vacuit/neixo">Neixo</a> Discord bot — hosted on GitHub Pages at <a href="https://vacuit.github.io/xo/"><strong>vacuit.github.io/xo</strong></a>.</p>
</div>

---

## Features

- **Landing Page (`#/`):** Overview of bot capabilities, live synced-lyrics card preview, and direct links to explore commands or request access via [Discord](https://discord.com/users/887382911924441139).
- **Command Explorer (`#/commands`):** Searchable, filterable index of **433 commands across 15 categories** loaded dynamically from `commands.json` with aliases, parameters, examples, and permission badges.
- **Embed Builder (`#/builder`):** Interactive Discord embed mockup with live preview, JSON import/export, and `.embed` command generator.

---

## Tech Stack

- Zero-build static site: vanilla HTML (`index.html`, `home.html`), modular CSS (`assets/css/`), and native ES modules (`assets/js/`).
- `commands.json` is generated from `neixo/print_help.py`.

---

## Local Preview & Verification

```bash
python3 -m http.server 8080
```

Before committing changes:

```bash
node --check assets/js/*.js
python3 -c "import json; json.load(open('commands.json'))"
```

When `commands.json` or CSS/JS files change, bump `DATA_VERSION` / `ASSET_VERSION` in `assets/js/config.js` and the `?v=` query strings in `index.html`.
