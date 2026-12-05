# Increment — UI/UX audit fixes (2026-12-05)

> Status: built and verified. `scripts/tests/uiux_audit_test.sh` passes 17/17. It was committed red
> first, with 125 FAIL lines. A headless-Chrome walk passed at 500 and 1400 px: keyboard drill-down,
> zoom, pan and fit, the EN/HU switch, and no document scroll. The owner's acceptance walk is still
> open (A9). Owner order 2026-12-05 ("finish them, use forks"): fix every FAIL row of
> claude-base `docs/audits/2026-12-05-lookin-ui-ux-audit.md` (lookin `c1ca811`).
> This increment lives in the tooltip spec folder because it is the folder for lookin's viewer chrome.
> It is the nearest one; the tooltip contract itself (U1–U7) is unchanged.
> Status legend: `[x]` verified · `[~]` partial · `[ ]` planned.

## Intent

The viewer was built before the template, token, viewport and keyboard rules existed, and it was
never brought up to them:

- HTML is built as strings into `innerHTML`, so a YAML title, an error text or a Markdown document
  can inject markup.
- The vendor scripts fall back to CDNs through inline `onerror` handlers.
- Drill-down works only with a pointer.
- The accent fails contrast.
- The chrome is English only, although the page has an EN/HU switch.

This increment fixes the cause in each area: the DOM API, the vendor links, the key handling, the
palette and the strings.

## Decisions (by the platform rule; lookin has no Level-3 exception for them)

- **One palette per project.** The landing page takes lookin's tokens from one shared `tokens.css`.
  Its own names (`--accent`, `--text`, …) become aliases of those tokens, so the teal palette goes.
- **The brand red stays the primitive.** `--accent-color #C42728` stays as the tint source. Text and
  state markers use a derived ink, `--accent-ink`, which meets 4.5:1 on every surface (DES-09:
  a named derived token, not a silent recolour). `--info-color` and `--border-color` are lifted to
  pass as well.
- **Source colours are a tone, not a hex.** A YAML source names a palette role (`tone: info`).
  The CSS maps the role to a token, so no colour from data is written inline. A source's icon moves
  into the same YAML entry, since the source-to-icon map is data (A3).
- **Chrome strings live in one data file, `i18n.json`, with `en` and `hu`.** HTML elements carry
  only keys (`data-i18n`, `data-i18n-tip`). The language switch re-applies the strings and the
  layer titles, and sets `<html lang>`.
- **Dark theme only stays.** It is lookin's Level-3 note (`CLAUDE.md`). This increment adds no
  second theme.

## Requirements (EARS)

| Id | Audit | Requirement |
|---|---|---|
| UA-S1 | S-04 | `app.js` **shall not** use `innerHTML`, `outerHTML` or `insertAdjacentHTML`. The DOM is built with `createElement` and `textContent`. |
| UA-S2 | S-04 | **When** a Markdown document is shown, the viewer **shall** render a raw HTML token as escaped text. It **shall** drop the target of a link or image whose scheme is not http, https or mailto (relative paths and fragments allowed), after decoding character references and stripping control characters. |
| UA-S3 | S-04, G-02 | `app.js` **shall not** write an inline style that carries a colour or font, either as a `style=` string or as a `style.color` / `style.background` property. Region geometry stays inline (percent positions, `CLAUDE.md`). |
| UA-S4 | S-01 | `index.html` **shall** load only vendored assets: no `onerror` attribute and no `http(s)://` URL. |
| UA-S5 | S-02 | `landing.html` **shall** carry no `<style>` block and no `style=` attribute. Its stylesheet **shall** declare no colour literal: colours come from `tokens.css`, the one palette. |
| UA-S6 | S-03 | The shell **shall** be viewport-locked: `body` is a flex column of `height: 100vh` with `overflow: hidden`, and header and footer are flex rows that are neither `position: fixed` nor `sticky`. |
| UA-X1 | X-01 | Every click region, TOC item and TOC group header **shall** be keyboard-operable: a `<button>`, or `role` plus `tabindex="0"` plus an Enter/Space handler. A group header **shall** carry `aria-expanded`. |
| UA-X2 | X-02 | The diagram **shall** offer keyboard zoom in, zoom out and fit (`+`, `-`, `0`) and arrow-key pan, plus icon buttons for zoom and fit. |
| UA-X3 | X-03 | Every declared foreground/background pair **shall** meet 4.5:1 for text and 3:1 for non-text. The pairs are text and accent ink on the three surfaces, borders, and tone icons on the TOC background. A focus ring **shall** be visible (`:focus-visible`). |
| UA-X4 | found 2026-12-05, done | **When** a Markdown document is shown, every heading **shall** carry an `id`: the GitHub slug of its text (lower case, punctuation dropped, spaces to `-`, a repeat numbered `-1`, `-2`). A `doc.md#slug` reference from a config and an in-document `#slug` link **shall** scroll the panel to that heading without changing the page address. |
| UA-C1 | C-01, C-02 | Every icon-only button **shall** carry `aria-label` and `data-tip`. Back, Home and the language switch **shall** be icon-only, with no text span inside. |
| UA-C2 | C-03 | No `ph-robot` glyph **shall** appear; the AI glyph is `ph-sparkle`. |
| UA-C3 | C-04 | `index.html` **shall** carry no literal English tip, label or hint. Chrome text **shall** come from `i18n.json`, which **shall** have the same keys in `en` and `hu`. |
| UA-C4 | C-05 | The language switch **shall not** overwrite its own content; it keeps its glyph. |
| UA-C5 | found 2026-12-05 | No diagram source (`layers/**/*.mmd`), config tooltip (`configs/*.yaml`) or document (`docs/**/*.md`) **shall** carry the robot emoji 🤖 as the AI mark. A diagram label cannot carry `ph-sparkle`, so the label says AI in words; the pre-rendered PNGs are regenerated from the changed sources with `generate_png.sh`. |
| UA-G1 | G-01 | Outside `:root`, `style.css` **shall** carry no hex colour and no `rgb()`/`rgba()` with a numeric first argument. |
| UA-G2 | G-03 | Every `font-family` in `style.css` **shall** be a `var(--font-*)` token. |
| UA-G3 | G-04 | `.loading` **shall** have no fixed `height`. The diagram canvas **shall** have no literal `min-height` and no `vh` cap: it fills the main area (`flex: 1 1 auto; min-height: 0`). |
| UA-G4 | G-05 | `style.css` **shall** carry one global `*` scrollbar rule that is thin and token-driven. No component **shall** restyle a scrollbar. |

## Tests

All tests are T1: they read files only, plus one Node run of `app.js` with stubs. They are
`scripts/tests/uiux_audit_test.sh`, one test id per requirement (`UA-S1` … `UA-G4`), and they are
committed red before the fix.

- UA-S2 is behavioural. Node loads `vendor/marked.min.js` and `app.js` in a sandbox and calls the
  exposed renderer on hostile input: `<script>`, `<img onerror>`, `javascript:` links and an
  entity-encoded `javascript:` link.
- UA-X3 computes WCAG ratios from the `:root` values.
- UA-X4 is behavioural: the Node run renders headings (a repeat, punctuation, an emoji) and checks the ids; a scan checks the panel's delegated `a[href^="#"]` handler calls `scrollToAnchor`. Since marked v5 the parser no longer writes heading ids, so the config anchors (`jiramntr/security.md#folder-acl`) found nothing.
- The browser check of the keyboard walk and the rendered contrast is the owner's acceptance (A9).

## Out of scope

- The WARN rows, except where the same edit fixes them:
  - `ph-globe` becomes `ph-translate`;
  - `<html lang>` follows the switch;
  - `:focus-visible`;
  - the `#555` border;
  - the source-to-icon map moves to YAML;
  - error text becomes a localised message.
- `tooltip.js` is a byte copy owned by foundation-ui and is not touched here.
