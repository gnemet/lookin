# Static-Discipline Rules — lookin

> **Level 3.** Contract: `../../../docs/00_axioms.md`; platform rules index `../../../docs/all_rules_for_claude.md`.

These rules load whenever you work on lookin.

## Build-step-free, forever

The site must work by opening `index.html` directly in a browser. This rules out:

- Any bundler / transpiler at runtime (webpack, vite, rollup, esbuild, parcel)
- Any TypeScript / SCSS / Babel compile step in the load path
- `npm install` as a deployment step (development-only `npm install` for `generate_png.sh` is fine)

The only valid `package.json` purpose: offline diagram generation via `mermaid-cli`. Never extend it.

## Allowed runtime dependencies

```html
<script src="vendor/mermaid.min.js"></script>
<script src="vendor/js-yaml.min.js"></script>
<script src="vendor/marked.min.js"></script>
```

That's it. No others without an explicit conversation.

## Icon library

**Phosphor icons only** — never Font Awesome.

## File layout

| File | Purpose |
|---|---|
| `index.html` | Single entry, minimal scaffold |
| `app.js` | All JS — config loading, rendering, drill-down |
| `style.css` | All CSS — dark theme only |
| `tokens.css` | The one palette (`:root` tokens) — imported by `style.css`, linked by `landing.html` |
| `i18n.json` | The viewer chrome's texts, `en` and `hu` with the same keys (`data-i18n*` attributes) |
| `landing.css` | The landing page's CSS (colours only from `tokens.css`) |
| `configs/<project>.yaml` | Per-project diagram + catalog config |
| `catalogs/<project>/*.yaml` | Per-project drill-down catalog |
| `assets/*.png` | Pre-rendered diagrams (preferred) |
| `assets/*.mmd` | Mermaid sources (PNG-fallback) |

## Drill-down convention

- Overlay regions positioned by **percentage**, never pixels
- Action types: `drilldown`, `doc`, `url`, `catalog`
- Catalog actions resolve into `catalogs/<project>/<catalog>.yaml`

## Deploy

`./deploy.sh` — copies static files to the prod server (target in the local `.env.deploy`). No build step in the deploy path.

## What lookin currently visualizes

Per `projects.md`, only **jiramntr** is in the catalog (`catalogs/jiramntr/` — 6 files). Other projects (johanna, ai-chat, datagrid, mcp-forge, pipeline-forge) are *future* targets — do not claim coverage that does not exist on disk.
