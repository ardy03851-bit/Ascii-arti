# Ascii-arti — Professional Web ASCII Art Studio

A complete, privacy-first ASCII art studio that runs entirely in the browser.
No backend, no accounts, no build step — plain HTML, CSS and JavaScript.

**Open [`studio.html`](studio.html) to start drawing.**

---

## Website structure

| Page | Purpose |
|------|---------|
| `index.html` | Landing page: hero, feature grid, screenshots, CTA |
| `studio.html` | The studio application itself |
| `docs.html` | Documentation: getting started, tools, shortcuts, export/import, FAQ |
| `changelog.html` | Update log (rendered from `js/changelog-data.js`) |
| `about.html` | About / privacy / technology |
| `robots.txt`, `sitemap.xml` | Crawl hints for the site |

Shared assets: `css/base.css` (tokens + theming), `css/components.css`
(UI widgets), `css/pages.css` (site header/footer/landing/content styles),
`css/app.css` (studio layout), `assets/` (favicons, icons, hero screenshot),
`manifest.webmanifest` (PWA manifest, `start_url → studio.html`).

## Application source layout

```
js/
  core/
    util.js         DOM/event helpers, colour utils
    state.js        global state + event bus
    grid.js         typed cell grid + Doc model
    history.js      undo stack — AA.history.write() is the ONLY safe cell API
    renderer.js     canvas renderer (checkerboard, grid, ants, overlays)
    charsets.js     character sets, ramps, stamps
    brushes.js      14-brush engine (spacing/scatter/hardness/pressure)
    tools.js        tool handlers (draw/select/fill/shapes/move/pan/zoom)
    image2ascii.js  image → ASCII converter (presets, dither, colour modes)
    io.js           export (PNG/SVG/HTML/ANSI/TXT/JSON/GPL) + import parsers
  ui/
    dialogs.js      modal system, toasts, confirm/prompt helpers
    panels.js       right dock (color/layers/brushes/chars/history/settings)
    menus.js        top menus incl. File/Edit/Image/View/Layer/Help
    texttool.js     on-canvas text input (touch keyboard friendly)
    export.js       export dialog + clipboard copy-as
    settings.js     preferences dialog, canvas-size dialog, shortcuts dialog
    updates.js      update-log dialog (reads js/changelog-data.js)
  app.js            bootstrap: document lifecycle, autosave, shortcuts
  changelog-data.js SHARED changelog data (studio dialog + website)
```

### Architecture notes

- Everything hangs off the global `window.AA` namespace; classic scripts loaded
  in dependency order (see the bottom of `studio.html`).
- Modules communicate through the event bus: `doc:dirty`, `doc:replaced`,
  `change:<key>`, `history:changed`, `layers:changed`, `selection:changed`,
  `modal:opened/closed`.
- `window.__AA_READY__ = true` is set when boot finishes (used by tests).
- **Mutating a cell**: always `AA.history.write(layer, idx, cell)` — never
  assign `layer.cells[idx]` directly or undo breaks.
- Structural doc changes: `AA.app.structural(label, fn)` (wraps
  `history.begin/commit`).
- Modal `close()` removes the overlay **immediately** — do not reintroduce
  deferred removal timers (they are flaky in headless tests).

## Editing the changelog

1. Open `js/changelog-data.js`.
2. Add a new entry object at the top of `entries` with
   `version`, `date`, `tag: 'current'`, and `items: [...]`.
3. Demote the previous `current` entry (remove its `tag` or set `beta`).
4. Bump `version` in the same file — it feeds the studio dialog footer,
   `about.html`, and the changelog page.

## Editing content pages

The four site pages share the same header/footer markup and
`css/pages.css`. Keep nav links (`Home / Docs / Changelog / About / Open
Studio`) in sync across all four files when adding pages.

## Icons & favicons

Regenerate from the ASCII logo:

```bash
node scripts/gen-icons.mjs
```

Writes `assets/favicon.svg|ico`, `favicon-{16,32,48,64}.png`,
`apple-touch-icon.png`, `icon-{192,512}.png`.

## Testing

The E2E suite drives a real headless Chromium (Playwright) against a local
static server:

```bash
LD_LIBRARY_PATH=/tmp/al2023/lib node scripts/e2e.mjs
```

- Requires `@sparticuz/chromium` + `playwright-core` (see `.cache/testenv/`)
  and `/tmp/al2023/lib` shared libraries.
- Covers: boot, tools/brushes/undo, line & wand, all panels, menus + Esc,
  zoom, theme, layers, text tool, every export format, imports,
  image→ASCII, dialogs (incl. destructive-resize confirm), iPad touch,
  phone layout, site pages (landing/docs/changelog/about), console errors.
- Screenshots land in `.cache/test-results/`; `results.json` holds the full
  check list. Current status: **all checks passing**.

### Manual QA checklist

- Draw with several brushes at different sizes/opacities; undo/redo.
- Lasso + magic wand in all three modes on a coloured image import.
- Drop an image on the canvas → convert; drop with Alt → reference layer.
- Export every format; re-import the JSON project.
- iPad: one-finger draw, two-finger pan/pinch, two/three-finger tap undo/redo.
- Toggle light/dark and reload — theme persists; refresh restores autosave.

## Updating later

- **New brush**: add an entry to `BRUSHES` in `js/core/brushes.js` — the
  Brushes panel and menu pick it up automatically.
- **New charset**: add to `CHARSETS` in `js/core/charsets.js`.
- **New export format**: implement in `js/core/io.js`, wire a button in
  `js/ui/export.js`.
- **New preference**: add to defaults in `js/core/state.js`, render a control
  in `js/ui/settings.js`, consume via `AA.state.settings.<key>`.

---

MIT-style: use, modify and share freely.
