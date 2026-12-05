#!/usr/bin/env bash
# uiux_audit_test.sh — T1 tests for the 2026-12-05 UI/UX audit fixes (UA-S1 … UA-G4)
# Kind: test
# Spec: docs/specs/themed-tooltip-rollout/increment-uiux-audit-2026-12-05.md
#
# Usage:
#   bash scripts/tests/uiux_audit_test.sh
#   Exit 0 = every test passes · exit 1 = at least one FAIL · exit 2 = the test could not run.
#
# Subject: index.html, landing.html, app.js, style.css, tokens.css, landing.css, i18n.json, configs/*.yaml.
# Covers:  UA-S1 app.js uses no innerHTML / outerHTML / insertAdjacentHTML.
#          UA-S2 the exposed Markdown renderer escapes raw HTML and drops unsafe link schemes (Node run).
#          UA-S3 app.js writes no inline colour / font / spacing style and no style= string.
#          UA-S4 index.html has no onerror attribute and no http(s) URL.
#          UA-S5 landing.html has no <style> / style=, links tokens.css; landing.css has no colour literal.
#          UA-S6 body is a viewport-locked flex column; header / footer are not fixed or sticky.
#          UA-X1 click regions, TOC items and group headers are buttons; group headers carry aria-expanded.
#          UA-X2 keyboard zoom (+ - 0) and arrow pan in app.js; zoom / fit buttons in index.html.
#          UA-X4 rendered headings carry slug ids; a delegated #anchor handler scrolls the doc panel (Node run).
#          UA-X3 declared contrast pairs meet 4.5:1 (text) / 3:1 (non-text); a :focus-visible rule exists.
#          UA-C1 every icon-only button has a tip and a label, and no text inside.
#          UA-C2 no ph-robot glyph.
#          UA-C3 index.html has no literal English chrome; i18n.json has matching en / hu keys for every key used.
#          UA-C4 toggleLang does not overwrite the switch's content.
#          UA-G1 no hex / numeric rgb() outside :root in style.css.
#          UA-G2 every font-family is a var(--font-*) token.
#          UA-G3 .loading has no fixed height; the canvas has no literal min-height and no vh cap.
#          UA-G4 one global * scrollbar rule (thin, tokens); no component scrollbar restyle.
# Why:     lookin has no Go and no build step, and UA-S2 needs Node with the vendored marked: pf has no JS adapter.
# Needs:   python3, node.
# See:     scripts/check/check_tooltips.sh (the same scan pattern) · claude-base docs/audits/2026-12-05-lookin-ui-ux-audit.md
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
case "${1:-}" in
	-h|--help) awk 'NR>1 && /^#/ {sub(/^# ?/, ""); print; next} NR>1 {exit}' "$0"; exit 0 ;;
esac
command -v python3 >/dev/null 2>&1 || { echo "uiux_audit_test: python3 is required" >&2; exit 2; }
command -v node >/dev/null 2>&1 || { echo "uiux_audit_test: node is required for UA-S2" >&2; exit 2; }

# ── UA-S2: run the renderer in a Node sandbox on hostile Markdown ───────────
s2=$(ROOT="$ROOT" node - <<'JS' 2>&1
const fs = require('fs'), vm = require('vm'), root = process.env.ROOT;
const noop = () => {};
const el = () => ({ addEventListener: noop, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  setAttribute: noop, appendChild: noop, replaceChildren: noop, style: {}, dataset: {} });
const doc = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  addEventListener: noop, createElement: el, documentElement: { lang: 'en' } };
const ctx = { console: { log: noop, warn: noop, error: noop }, document: doc, location: { search: '' },
  URLSearchParams, setTimeout, clearTimeout };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(root + '/vendor/marked.min.js', 'utf8'), ctx);
vm.runInContext(fs.readFileSync(root + '/app.js', 'utf8'), ctx);
const f = ctx.lookInMarkdownHtml;
if (typeof f !== 'function') { console.log('FAIL UA-S2: app.js exposes no window.lookInMarkdownHtml(md)'); process.exit(0); }
const out = f([
  '<script>alert(1)</script>',
  'x <img src=x onerror=alert(2)> y',
  '[a](javascript:alert(3))',
  '[b](jav&#x61;script:alert(4))',
  '![c](JAVASCRIPT:alert(5))',
  '[ok](https://example.com/x)',
].join('\n\n'));
const dec = out.replace(/&#x([0-9a-f]+);?/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);?/g, (_, n) => String.fromCodePoint(+n)).replace(/&colon;/gi, ':');
const bad = [];
if (/<script/i.test(out)) bad.push('raw <script> survives');
if (/<img[^>]*onerror/i.test(out)) bad.push('raw <img onerror> survives');
if (/(href|src)\s*=\s*"\s*javascript:/i.test(dec)) bad.push('a javascript: target survives');
if (!/href="https:\/\/example\.com\/x"/.test(out)) bad.push('the https link was lost');
console.log(bad.length ? 'FAIL UA-S2: ' + bad.join('; ') : 'ok   UA-S2: raw HTML escaped, unsafe schemes dropped');
JS
)
echo "$s2"
fails=0
grep -q '^FAIL' <<<"$s2" && fails=1

# ── UA-X4: heading ids (Node run) and the in-panel #anchor handler (scan) ───
x4=$(ROOT="$ROOT" node - <<'JS' 2>&1
const fs = require('fs'), vm = require('vm'), root = process.env.ROOT;
const noop = () => {};
const el = () => ({ addEventListener: noop, classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
  setAttribute: noop, appendChild: noop, replaceChildren: noop, style: {}, dataset: {} });
const doc = { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
  addEventListener: noop, createElement: el, documentElement: { lang: 'en' } };
const ctx = { console: { log: noop, warn: noop, error: noop }, document: doc, location: { search: '' },
  URLSearchParams, setTimeout, clearTimeout };
ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(root + '/vendor/marked.min.js', 'utf8'), ctx);
const src = fs.readFileSync(root + '/app.js', 'utf8');
vm.runInContext(src, ctx);
const out = ctx.lookInMarkdownHtml(['# Security Architecture', '### Folder ACL', '### RLS Tokens', '## Tables', '## Tables',
  '## \u{1F9E0} ragdb — RAG Database', '## Partitions (by collection)'].join('\n\n'));
const bad = [];
for (const id of ['security-architecture', 'folder-acl', 'rls-tokens', 'tables', 'tables-1', '-ragdb--rag-database', 'partitions-by-collection']) {
  if (!out.includes('id="' + id + '"')) bad.push('no heading id "' + id + '"');
}
const again = ctx.lookInMarkdownHtml('## Tables');
if (!again.includes('id="tables"')) bad.push('slug counter leaks across documents');
if (!/a\[href\^="#"\]/.test(src) || !/scrollToAnchor\(/.test(src.split('a[href^="#"]')[1] || '')) bad.push('no delegated a[href^="#"] handler that calls scrollToAnchor');
console.log(bad.length ? 'FAIL UA-X4: ' + bad.join('; ') : 'ok   UA-X4: headings carry slug ids; #anchors scroll the panel');
JS
)
echo "$x4"
grep -q '^FAIL' <<<"$x4" && fails=1

ROOT="$ROOT" python3 - <<'PY'
import json, os, re, sys
root = os.environ["ROOT"]
def read(p):
    try:
        return open(os.path.join(root, p), encoding="utf-8").read()
    except FileNotFoundError:
        return None
fails = 0
def res(tid, problems, okmsg):
    global fails
    if problems:
        fails += 1
        for p in problems:
            print(f"FAIL {tid}: {p}")
    else:
        print(f"ok   {tid}: {okmsg}")

def blocks(css):
    """Innermost rule blocks as (selector, body); comments stripped."""
    css = re.sub(r"/\*.*?\*/", "", css or "", flags=re.S)
    return [(s.strip().split(";")[-1].strip(), b) for s, b in re.findall(r"([^{}]+)\{([^{}]*)\}", css)]

app = read("app.js") or ""
idx = read("index.html") or ""
land = read("landing.html") or ""
style = read("style.css") or ""
tokens = read("tokens.css")
lcss = read("landing.css")
i18n_raw = read("i18n.json")
style_blocks = blocks(style)

# UA-S1
hits = [f"app.js:{i}: {l.strip()[:90]}" for i, l in enumerate(app.splitlines(), 1)
        if re.search(r"\.innerHTML\b|\.outerHTML\b|insertAdjacentHTML", l)]
res("UA-S1", hits, "no innerHTML / outerHTML / insertAdjacentHTML")

# UA-S3
hits = [f"app.js:{i}: {l.strip()[:90]}" for i, l in enumerate(app.splitlines(), 1)
        if re.search(r"style\s*=\s*[\\]?[\"']|\.style\.(color|background\w*|font\w*|padding\w*|margin\w*)\b", l)]
res("UA-S3", hits, "no inline colour / font / spacing style")

# UA-S4
hits = []
if re.search(r"\bonerror\s*=", idx): hits.append("index.html carries an onerror attribute")
for u in re.findall(r"https?://[^\s'\"<>]+", idx): hits.append(f"index.html references {u}")
res("UA-S4", hits, "index.html loads vendored assets only")

# UA-S5
hits = []
if re.search(r"<style\b", land, re.I): hits.append("landing.html carries a <style> block")
if re.search(r"\sstyle\s*=", land, re.I): hits.append("landing.html carries a style= attribute")
if 'href="tokens.css"' not in land: hits.append("landing.html does not link tokens.css")
if lcss is None: hits.append("landing.css is missing")
else:
    for m in re.finditer(r"#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d", re.sub(r"/\*.*?\*/", "", lcss, flags=re.S)):
        hits.append(f"landing.css colour literal {m.group(0)}")
if tokens is None: hits.append("tokens.css is missing")
res("UA-S5", hits, "landing uses tokens.css and landing.css, no inline style")

# UA-S6
def rule(sel, bl=style_blocks):
    return " ".join(b for s, b in bl if s == sel)
hits = []
body = rule("body")
for need in (r"height:\s*100vh", r"overflow:\s*hidden", r"display:\s*flex", r"flex-direction:\s*column"):
    if not re.search(need, body): hits.append(f"body lacks {need.replace(chr(92)+'s*', ' ')}")
if re.search(r"min-height:\s*100vh", body): hits.append("body still grows with min-height: 100vh")
for sel in ("header", "footer"):
    if re.search(r"position:\s*(fixed|sticky)", rule(sel)): hits.append(f"{sel} is position: fixed/sticky")
res("UA-S6", hits, "viewport-locked shell")

# UA-X1
hits = []
made = dict(re.findall(r"(?:const|let|var)\s+(\w+)\s*=\s*document\.createElement\('(\w+)'\)", app))
for var, cls in re.findall(r"(\w+)\.className\s*=\s*'([\w-]+)", app):
    if cls in ("click-region", "toc-item", "toc-group-header") and made.get(var) != "button":
        hits.append(f"{cls} is created as <{made.get(var, '?')}>, not a <button>")
if "aria-expanded" not in app: hits.append("no aria-expanded on the TOC group headers")
res("UA-X1", hits, "drill-down, TOC items and group headers are buttons")

# UA-X2
hits = []
for k in ("'+'", "'-'", "'0'", "'ArrowLeft'", "'ArrowRight'", "'ArrowUp'", "'ArrowDown'"):
    if k not in app: hits.append(f"app.js handles no {k} key")
for b in ("btn-zoom-in", "btn-zoom-out", "btn-zoom-fit"):
    if f'id="{b}"' not in idx: hits.append(f"index.html has no #{b}")
res("UA-X2", hits, "keyboard zoom, fit and pan")

# UA-X3
def lum(h):
    h = h.lstrip("#")
    if len(h) == 3: h = "".join(c * 2 for c in h)
    def ch(v):
        v /= 255
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = (int(h[i:i + 2], 16) for i in (0, 2, 4))
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)
def ratio(a, b):
    la, lb = lum(a), lum(b)
    return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
pal = {}
for s, b in blocks(tokens if tokens is not None else style):
    if s == ":root":
        pal.update(dict(re.findall(r"--([\w-]+):\s*(#[0-9a-fA-F]{3,6})\b", b)))
surfaces = ["primary-bg", "secondary-bg", "card-bg"]
pairs = [(f, s, 4.5, "text") for f in ("text-color", "text-muted", "accent-ink", "info-color") for s in surfaces]
pairs += [(f, s, 3.0, "non-text") for f in ("border-color", "accent-ink") for s in surfaces]
pairs += [(f"{t}-color", "primary-bg", 3.0, "tone icon")
          for t in ("info", "success", "warning", "danger", "violet", "teal")]
hits = []
for f, s, need, kind in pairs:
    if f not in pal or s not in pal:
        hits.append(f"--{f if f not in pal else s} is not declared as a hex token")
        continue
    r = ratio(pal[f], pal[s])
    if r < need: hits.append(f"--{f} on --{s} is {r:.2f}:1, {kind} needs {need}:1")
if ":focus-visible" not in style: hits.append("style.css has no :focus-visible rule")
res("UA-X3", sorted(set(hits)), f"{len(pairs)} declared pairs pass; focus ring present")

# UA-C1
hits = []
for m in re.finditer(r"<button\b([^>]*)>(.*?)</button>", idx, re.S):
    attrs, inner = m.group(1), m.group(2)
    bid = (re.search(r'id="([^"]+)"', attrs) or [None, "?"])[1]
    text = re.sub(r"<[^>]+>", "", inner).strip()
    if text: hits.append(f"#{bid} carries text '{text}'")
    if "<span" in inner: hits.append(f"#{bid} has a <span> inside")
    if not re.search(r"\bdata-(i18n-)?tip=", attrs): hits.append(f"#{bid} has no data-tip")
    if not re.search(r"\baria-label=|\bdata-i18n-label=", attrs): hits.append(f"#{bid} has no aria-label")
res("UA-C1", hits, "icon-only buttons with tip and label")

# UA-C2
hits = []
for p in ["app.js", "index.html", "landing.html"] + [os.path.join("configs", f) for f in sorted(os.listdir(os.path.join(root, "configs")))]:
    if "ph-robot" in (read(p) or ""): hits.append(f"{p} uses ph-robot")
res("UA-C2", hits, "no ph-robot")

# UA-C3
hits = []
for m in re.finditer(r'\b(data-tip|aria-label)="([^"]*[A-Za-z][^"]*)"', idx):
    hits.append(f"index.html literal {m.group(1)}=\"{m.group(2)}\"")
bodyhtml = re.sub(r"<(script|style)\b.*?</\1>|<!--.*?-->", "", idx.split("<body", 1)[-1], flags=re.S)
for t in re.findall(r">([^<>]+)<", bodyhtml):
    t = t.strip()
    if t and t not in ("LookIn", "|", "PNG", "YAML", "Marked") and re.search(r"[A-Za-z]", t):
        hits.append(f"index.html literal text '{t}'")
keys = set(re.findall(r'data-i18n(?:-tip|-label)?="([^"]+)"', idx))
keys |= set(re.findall(r"\bt\('([\w.]+)'", app))
if i18n_raw is None: hits.append("i18n.json is missing")
else:
    d = json.loads(i18n_raw)
    en, hu = set(d.get("en", {})), set(d.get("hu", {}))
    for k in sorted(en ^ hu): hits.append(f"i18n.json key {k} is not in both en and hu")
    for k in sorted(keys - en): hits.append(f"key {k} is used but not in i18n.json")
    if not keys: hits.append("no element carries a data-i18n key")
res("UA-C3", hits, f"chrome text from i18n.json ({len(keys)} keys, en = hu)")

# UA-C4
hits = []
if re.search(r"btn-lang'\)\.(textContent|innerText|innerHTML)\s*=", app):
    hits.append("toggleLang overwrites #btn-lang")
res("UA-C4", hits, "language switch keeps its glyph")

# UA-C5
hits = []
for base, ext in (("layers", ".mmd"), ("configs", ".yaml"), ("docs", ".md")):
    for dp, _, fs in os.walk(os.path.join(root, base)):
        if os.path.join(root, "docs", "specs") in dp: continue
        for fn in fs:
            if fn.endswith(ext):
                rel = os.path.relpath(os.path.join(dp, fn), root)
                for n, line in enumerate((read(rel) or "").splitlines(), 1):
                    if "\U0001F916" in line: hits.append(f"{rel}:{n} robot emoji")
res("UA-C5", hits, "no robot emoji in diagrams, configs or docs")

# UA-G1
hits = []
for s, b in style_blocks:
    if s == ":root": continue
    for m in re.finditer(r"#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d", b):
        hits.append(f"style.css '{s[:40]}' literal {m.group(0)}")
res("UA-G1", hits, "no colour literal outside :root")

# UA-G2
hits = []
for name, css in (("style.css", style), ("landing.css", lcss or "")):
    for s, b in blocks(css):
        for v in re.findall(r"font-family:\s*([^;]+)", b):
            if not v.strip().startswith("var(--font-"):
                hits.append(f"{name} '{s[:40]}' font-family: {v.strip()}")
res("UA-G2", hits, "font families from tokens")

# UA-G3
hits = []
if re.search(r"(^|[^-])height:\s*\d", rule(".loading")): hits.append(".loading has a fixed height")
dc = rule("#diagram-container")
if re.search(r"min-height:\s*[1-9]\d*px", dc): hits.append("#diagram-container has a literal px min-height")
if not re.search(r"min-height:\s*0", dc): hits.append("#diagram-container lacks min-height: 0")
if re.search(r"\d+vh", rule("#diagram svg")): hits.append("#diagram svg is capped by a vh value")
res("UA-G3", hits, "content-sized loading box, filling canvas")

# UA-G4
hits = []
star = rule("*")
if not re.search(r"scrollbar-width:\s*thin", star): hits.append("no global * { scrollbar-width: thin }")
if not re.search(r"scrollbar-color:\s*var\(--", star): hits.append("global scrollbar-color is not a token")
for s, b in style_blocks:
    if "scrollbar" in s and not s.startswith("*"):
        hits.append(f"component scrollbar restyle '{s}'")
res("UA-G4", hits, "one global themed scrollbar")

sys.exit(1 if fails else 0)
PY
py=$?
[ $py -eq 1 ] && fails=1
[ $py -gt 1 ] && exit 2
exit $fails
