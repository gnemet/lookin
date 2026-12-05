// LookIn — Interactive Architecture Viewer
// YAML-controlled, Mermaid.js powered, hand-drawn style

(function () {
    'use strict';

    let config = null;
    let currentLayer = null;
    let history = [];
    let lang = 'en';
    let strings = {};   // i18n.json: the chrome's texts, { en: {...}, hu: {...} } (C-04)

    // ── DOM refs ────────────────────────────────────────────────
    const $diagram = document.getElementById('diagram');
    const $title = document.getElementById('layer-title');
    const $sourceBadge = document.getElementById('source-badge');
    const $tablePanel = document.getElementById('table-panel');
    const $tableName = document.getElementById('table-name');
    const $tableContent = document.getElementById('table-content');
    const $tocSidebar = document.getElementById('toc-sidebar');

    // ── Init ────────────────────────────────────────────────────
    // A missing key shows the key itself, so a gap is visible, never a silent English fallback
    function t(key, vars) {
        let text = (strings[lang] && strings[lang][key]) || key;
        for (const [k, v] of Object.entries(vars || {})) text = text.replace('{' + k + '}', v);
        return text;
    }

    function applyI18n() {
        document.documentElement.lang = lang;
        document.querySelectorAll('[data-i18n]').forEach(n => { n.textContent = t(n.dataset.i18n); });
        document.querySelectorAll('[data-i18n-tip]').forEach(n => n.setAttribute('data-tip', t(n.dataset.i18nTip)));
        document.querySelectorAll('[data-i18n-label]').forEach(n => n.setAttribute('aria-label', t(n.dataset.i18nLabel)));
        const lc = document.getElementById('layer-count');
        if (lc && config && config.layers) lc.textContent = t('footer.layers', { n: config.layers.length });
    }

    async function init() {
        try {
            strings = await fetch('i18n.json').then(r => {
                if (!r.ok) throw new Error(`i18n.json (${r.status})`);
                return r.json();
            });
        } catch (err) {
            console.error('LookIn i18n error:', err);
        }
        applyI18n();
        showStatus($diagram, t('status.loading'));

        try {
            // Multi-enterprise: ?config=<name> (default: platform-base)
            const configName = new URLSearchParams(location.search).get('config') || 'platform-base';
            const cacheBust = `?v=${Date.now()}`;
            const yamlText = await fetch(`configs/${configName}.yaml` + cacheBust).then(r => {
                if (!r.ok) throw new Error(`Config "${configName}" not found (${r.status})`);
                return r.text();
            });
            config = jsyaml.load(yamlText);
            document.title = `LookIn 🔍 — ${config.title || configName}`;
            applyI18n();   // footer layer count
            const lu = document.getElementById('last-updated');
            if (lu) lu.textContent = new Date().toLocaleString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setupEvents();
            buildTOC();
            await navigateTo('enterprise');
        } catch (err) {
            showStatus($diagram, t('error.config'));
            console.error('LookIn init error:', err);
        }
    }

    // ── Events ──────────────────────────────────────────────────
    function setupEvents() {
        document.getElementById('btn-home').addEventListener('click', () => navigateTo('enterprise'));
        document.getElementById('btn-back').addEventListener('click', goBack);
        document.getElementById('btn-lang').addEventListener('click', toggleLang);
        document.getElementById('btn-close-panel').addEventListener('click', closePanel);
        // An in-document #slug link scrolls the doc panel to its heading; the page address stays (UA-X4).
        $tableContent.addEventListener('click', (e) => {
            const a = e.target.closest && e.target.closest('a[href^="#"]');
            if (!a || !$tableContent.contains(a)) return;
            e.preventDefault();
            scrollToAnchor(decodeURIComponent(a.getAttribute('href').slice(1)));
        });
        document.getElementById('btn-toc').addEventListener('click', toggleTOC);
        document.getElementById('btn-toc-close').addEventListener('click', toggleTOC);
        document.getElementById('btn-zoom-in').addEventListener('click', () => zoomBy(ZOOM_STEP));
        document.getElementById('btn-zoom-out').addEventListener('click', () => zoomBy(1 / ZOOM_STEP));
        document.getElementById('btn-zoom-fit').addEventListener('click', resetZoom);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if ($tocSidebar.classList.contains('open')) {
                    toggleTOC();
                } else if (!$tablePanel.classList.contains('hidden')) {
                    closePanel();
                } else if (history.length > 1) {
                    goBack();
                }
            }
            // Global keys never fire while the reader types (Escape above always does)
            if (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]')) return;
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.key === 'Backspace') {
                e.preventDefault();
                goBack();
            }
            if (e.key === 't' || e.key === 'T') {
                toggleTOC();
            }
            // Keyboard zoom, fit and pan: the equivalent of wheel zoom and drag pan (X-02)
            if (e.key === '+' || e.key === '=') { zoomBy(ZOOM_STEP); e.preventDefault(); }
            else if (e.key === '-') { zoomBy(1 / ZOOM_STEP); e.preventDefault(); }
            else if (e.key === '0') { resetZoom(); e.preventDefault(); }
            else if (PAN_KEYS[e.key] && !e.target.closest('#toc-sidebar, #table-panel')) {
                panX += PAN_KEYS[e.key][0];
                panY += PAN_KEYS[e.key][1];
                applyTransform();
                e.preventDefault();
            }
        });

        // Pan-zoom on diagram
        setupPanZoom();
    }

    // ── Pan & Zoom ──────────────────────────────────────────────
    let scale = 1, panX = 0, panY = 0, isPanning = false, startX, startY;
    const ZOOM_STEP = 1.1, ZOOM_MIN = 0.3, ZOOM_MAX = 5, PAN_STEP = 40;
    const PAN_KEYS = {
        'ArrowLeft': [PAN_STEP, 0], 'ArrowRight': [-PAN_STEP, 0],
        'ArrowUp': [0, PAN_STEP], 'ArrowDown': [0, -PAN_STEP],
    };

    function zoomBy(factor) {
        scale = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, scale * factor));
        applyTransform();
    }

    function setupPanZoom() {
        const container = document.getElementById('diagram-container');

        // Wheel zoom
        container.addEventListener('wheel', (e) => {
            e.preventDefault();
            zoomBy(e.deltaY > 0 ? 1 / ZOOM_STEP : ZOOM_STEP);
        }, { passive: false });

        // Drag pan
        container.addEventListener('mousedown', (e) => {
            // Only pan on middle-click or if not clicking a node
            if (e.button === 1 || (e.button === 0 && !e.target.closest('.node-drill, .node-doc'))) {
                isPanning = true;
                startX = e.clientX - panX;
                startY = e.clientY - panY;
                container.style.cursor = 'grabbing';
                e.preventDefault();
            }
        });

        document.addEventListener('mousemove', (e) => {
            if (!isPanning) return;
            panX = e.clientX - startX;
            panY = e.clientY - startY;
            applyTransform();
        });

        document.addEventListener('mouseup', () => {
            isPanning = false;
            document.getElementById('diagram-container').style.cursor = '';
        });

        // Double-click to reset
        container.addEventListener('dblclick', (e) => {
            if (!e.target.closest('.node-drill, .node-doc')) {
                resetZoom();
            }
        });
    }

    function applyTransform() {
        $diagram.style.transform = `translate(${panX}px, ${panY}px) scale(${scale})`;
        $diagram.style.transformOrigin = 'center center';
    }

    function resetZoom() {
        scale = 1; panX = 0; panY = 0;
        applyTransform();
    }

    // ── Navigation ──────────────────────────────────────────────
    async function navigateTo(layerId, catalog) {
        const layer = config.layers.find(l => l.id === layerId);
        if (!layer) {
            console.warn(`Layer "${layerId}" not found`);
            return;
        }

        // Handle catalog viewer (Level 4: table columns)
        if (layer.type === 'catalog_viewer' && catalog) {
            await showTableDetail(catalog);
            return;
        }

        currentLayer = layer;
        history.push(layerId);
        updateTitle();
        updateSourceBadge();
        closePanel();
        resetZoom();
        updateTOC(layerId);

        await renderDiagram(layer);
    }

    function goBack() {
        if (history.length <= 1) return;
        history.pop();
        const prevId = history[history.length - 1];
        history.pop(); // navigateTo will re-add
        navigateTo(prevId);
    }

    // ── DOM helpers: createElement + textContent, never an HTML string (S-04) ──
    function el(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text !== undefined && text !== null) node.textContent = String(text);
        return node;
    }

    function icon(name) {
        const i = el('i', 'ph ' + name);
        i.setAttribute('aria-hidden', 'true');
        return i;
    }

    // An SVG node cannot be a <button>: give it the button role, a tab stop and Enter/Space (X-01)
    function keyActivate(node, label) {
        node.setAttribute('role', 'button');
        node.setAttribute('tabindex', '0');
        node.setAttribute('aria-label', label);
        node.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                node.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            }
        });
    }

    function showStatus(container, text) {
        container.replaceChildren(el('div', 'loading', text));
    }

    // Mermaid returns SVG markup (sanitised by Mermaid's strict security level); it is parsed as
    // an SVG document and adopted, never assigned as an HTML string.
    function parseSvg(svgText) {
        const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml');
        return document.importNode(doc.documentElement, true);
    }

    // The reader sees a message in the page's language; the raw error goes to the console (X-04)
    function showPanelError(text) {
        $tableContent.replaceChildren(el('p', 'panel-error', text));
        $tablePanel.classList.remove('hidden');
        $tablePanel.classList.add('visible');
    }

    // ── Render Diagram ──────────────────────────────────────────
    async function renderDiagram(layer) {
        showStatus($diagram, t('status.rendering'));

        // Branch: explicit image mode
        if (layer.render === 'image' && layer.image) {
            await renderImageLayer(layer);
            return;
        }

        // Auto-PNG: prefer pre-rendered PNG over live Mermaid
        // PNGs with clickRegions provide drill-down without needing mermaid.js
        if (layer.file && layer.file.endsWith('.mmd')) {
            const pngPath = layer.file.replace('.mmd', '.png');
            try {
                const probe = await fetch(pngPath, { method: 'HEAD' });
                if (probe.ok) {
                    await renderImageLayer({ ...layer, image: pngPath, render: 'image' });
                    return;
                }
            } catch (e) { /* PNG not found, fall back to Mermaid */ }
        }

        try {
            let mmdText;
            if (layer.file) {
                mmdText = await fetch(layer.file + '?v=' + Date.now()).then(r => {
                    if (!r.ok) throw new Error(`Failed to load ${layer.file}: ${r.status}`);
                    return r.text();
                });
            } else {
                mmdText = generateAutoMermaid(layer);
            }

            // Inject handDrawn look if not already present
            if (!mmdText.includes('init')) {
                mmdText = `%%{init: {'look': 'handDrawn', 'theme': 'dark'}}%%\n` + mmdText;
            } else if (!mmdText.includes('handDrawn')) {
                mmdText = mmdText.replace("{'theme'", "{'look': 'handDrawn', 'theme'");
            }

            const id = 'mmd-' + Date.now();
            const { svg } = await window.mermaidLib.render(id, mmdText);
            $diagram.replaceChildren(parseSvg(svg));

            // Auto-fit SVG viewBox to show all nodes
            autoFitSVG();

            // Attach click handlers to nodes
            attachNodeClicks(layer);

            console.log(`[LookIn] Rendered layer: ${layer.id}`);
        } catch (err) {
            showStatus($diagram, t('error.render'));
            console.error('Render error:', err);
        }
    }

    // ── Render Image Layer (PNG mode) ────────────────────────────
    async function renderImageLayer(layer) {
        try {
            const wrapper = document.createElement('div');
            wrapper.className = 'image-layer';

            const img = document.createElement('img');
            img.src = layer.image + '?v=' + Date.now();
            img.alt = (lang === 'hu' && layer.title_hu) ? layer.title_hu : layer.title;
            img.draggable = false;

            // Wait for image to load to get natural dimensions
            await new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = () => reject(new Error(`Failed to load image: ${layer.image}`));
            });

            wrapper.appendChild(img);

            // Create click-region overlays
            if (layer.clickRegions && Array.isArray(layer.clickRegions)) {
                for (const region of layer.clickRegions) {
                    const [x, y, w, h] = region.rect || [0, 0, 10, 10];
                    const div = document.createElement('button');
                    div.type = 'button';
                    div.className = 'click-region';
                    div.style.left = x + '%';
                    div.style.top = y + '%';
                    div.style.width = w + '%';
                    div.style.height = h + '%';

                    // Tooltip
                    if (region.tooltip || region.label) {
                        div.setAttribute('data-tip', region.tooltip || region.label);
                        div.setAttribute('aria-label', region.tooltip || region.label);
                        const labelEl = document.createElement('span');
                        labelEl.className = 'region-label';
                        labelEl.textContent = region.label || '';
                        div.appendChild(labelEl);
                    }

                    // Visual indicator: drilldown = gold, doc = blue, url = green
                    if (region.url) {
                        div.classList.add('region-url');
                    } else if (region.doc) {
                        div.classList.add('region-doc');
                    } else if (region.drilldown || region.catalog) {
                        div.classList.add('region-drill');
                    }

                    // Click handler
                    div.addEventListener('click', (e) => {
                        e.stopPropagation();
                        console.log(`[LookIn] Image click-region: ${region.label} → ${region.drilldown || region.doc || region.url || 'static'}`);
                        if (region.url) {
                            window.open(region.url, '_blank');
                        } else if (region.doc) {
                            showDocPanel(region.doc);
                        } else if (region.catalog) {
                            showTableDetail(region.catalog);
                        } else if (region.drilldown) {
                            navigateTo(region.drilldown);
                        }
                    });

                    wrapper.appendChild(div);
                }
            }

            $diagram.replaceChildren(wrapper);

            console.log(`[LookIn] Rendered image layer: ${layer.id} (${layer.clickRegions?.length || 0} click regions)`);
        } catch (err) {
            showStatus($diagram, t('error.image'));
            console.error('Image render error:', err);
        }
    }

    // ── Auto-fit SVG viewBox to show all nodes ────────────────────
    function autoFitSVG() {
        const svgEl = $diagram.querySelector('svg');
        if (!svgEl) return;

        try {
            const bbox = svgEl.getBBox();
            const pad = 60; // extra room for jiggle animation
            svgEl.setAttribute('viewBox',
                `${bbox.x - pad} ${bbox.y - pad} ${bbox.width + pad * 2} ${bbox.height + pad * 2}`);
            svgEl.removeAttribute('width');
            svgEl.removeAttribute('height');
            svgEl.style.width = '100%';
            svgEl.style.height = 'auto';
            svgEl.style.overflow = 'visible';
            console.log(`[LookIn] Auto-fit viewBox: ${bbox.x},${bbox.y} ${bbox.width}x${bbox.height}`);
        } catch (e) {
            console.warn('[LookIn] autoFitSVG failed:', e);
        }
    }

    // ── Click Handlers (fixed: match by SVG node ID) ────────────
    function attachNodeClicks(layer) {
        if (!layer.nodes) return;

        // Mermaid generates SVG nodes with IDs like:
        // "flowchart-NODEID-0", "flowchart-NODEID-1", etc.
        // We match the YAML nodeId against the SVG element ID attribute.
        const svgEl = $diagram.querySelector('svg');
        if (!svgEl) return;

        let matchCount = 0;

        for (const [nodeId, nodeConfig] of Object.entries(layer.nodes)) {
            // Strategy 1: Find by SVG element ID containing the node name
            // Mermaid uses IDs like "flowchart-DWH-0" or "flowchart-JOHANNA-12"
            const nodeEl = svgEl.querySelector(`[id*="flowchart-${nodeId}-"]`) ||
                svgEl.querySelector(`[id*="${nodeId}"]`);

            if (nodeEl) {
                // Find the closest .node group element
                const nodeGroup = nodeEl.closest('.node') || nodeEl;

                // Only mark as interactive if node has an action
                const hasAction = nodeConfig.drilldown || nodeConfig.doc || nodeConfig.catalog;
                if (hasAction) {
                    nodeGroup.style.cursor = 'pointer';
                    const cssClass = nodeConfig.doc ? 'node-doc' : 'node-drill';
                    nodeGroup.classList.add(cssClass);
                    keyActivate(nodeGroup, nodeConfig.tooltip || nodeId);
                }

                if (nodeConfig.tooltip) {
                    nodeGroup.setAttribute('data-tip', nodeConfig.tooltip);
                }

                // Single-click = drill down, Double-click = show doc
                let clickTimer = null;

                nodeGroup.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (clickTimer) return; // ignore if waiting for dblclick
                    clickTimer = setTimeout(() => {
                        clickTimer = null;
                        console.log(`[LookIn] Click: ${nodeId} → ${nodeConfig.drilldown || nodeConfig.catalog || 'static'}`);
                        if (nodeConfig.catalog && !nodeConfig.drilldown) {
                            showTableDetail(nodeConfig.catalog);
                        } else if (nodeConfig.drilldown === 'table' && nodeConfig.catalog) {
                            showTableDetail(nodeConfig.catalog);
                        } else if (nodeConfig.drilldown) {
                            navigateTo(nodeConfig.drilldown, nodeConfig.catalog);
                        }
                    }, 250);
                });

                nodeGroup.addEventListener('dblclick', (e) => {
                    e.stopPropagation();
                    if (clickTimer) { clearTimeout(clickTimer); clickTimer = null; }
                    console.log(`[LookIn] DblClick: ${nodeId} → show doc`);

                    if (nodeConfig.doc) {
                        // Explicit doc property
                        showDocPanel(nodeConfig.doc);
                    } else if (nodeConfig.drilldown && nodeConfig.drilldown !== 'table') {
                        // Try docs/{drilldown}.md first, then fall back to .mmd
                        showDocPanel(nodeConfig.drilldown + '.md');
                    } else if (nodeConfig.catalog) {
                        showTableDetail(nodeConfig.catalog);
                    }
                });

                matchCount++;
                console.log(`[LookIn] Bound click: ${nodeId} (${nodeConfig.drilldown || 'table'})`);
            } else {
                // Strategy 2: Fallback — search all .node elements by label text
                const allNodes = svgEl.querySelectorAll('.node');
                for (const n of allNodes) {
                    const label = n.querySelector('.nodeLabel');
                    if (!label) continue;
                    const text = label.textContent.trim();

                    // Flexible match: check if label contains the nodeId
                    if (text.toUpperCase().includes(nodeId.toUpperCase()) ||
                        nodeId.toUpperCase().includes(text.toUpperCase().replace(/[^A-Z]/g, '').substring(0, 4))) {

                        // Only mark as interactive if node has an action
                        const hasAction = nodeConfig.drilldown || nodeConfig.doc || nodeConfig.catalog;
                        if (hasAction) {
                            n.style.cursor = 'pointer';
                            const cssClass = nodeConfig.doc ? 'node-doc' : 'node-drill';
                            n.classList.add(cssClass);
                            keyActivate(n, nodeConfig.tooltip || nodeId);
                        }

                        n.addEventListener('click', (e) => {
                            e.stopPropagation();
                            console.log(`[LookIn] Clicked (fallback): ${nodeId}`);
                            if (nodeConfig.doc) {
                                showDocPanel(nodeConfig.doc);
                            } else if (nodeConfig.drilldown === 'table' && nodeConfig.catalog) {
                                showTableDetail(nodeConfig.catalog);
                            } else if (nodeConfig.drilldown) {
                                navigateTo(nodeConfig.drilldown, nodeConfig.catalog);
                            }
                        });

                        matchCount++;
                        console.log(`[LookIn] Bound click (fallback): ${nodeId} via text "${text}"`);
                        break;
                    }
                }
            }
        }

        console.log(`[LookIn] Matched ${matchCount}/${Object.keys(layer.nodes).length} clickable nodes`);
    }

    // ── Table Detail Panel ──────────────────────────────────────
    async function showTableDetail(catalogFile) {
        try {
            const data = await fetch(`catalogs/${catalogFile}`).then(r => {
                if (!r.ok) throw new Error(`${r.status}`);
                return r.json();
            });

            $tableName.textContent = data.title || catalogFile.replace('.json', '');

            const parts = [];

            // Table metadata header
            if (data.description || data.schema || data.table_type) {
                const meta = el('div', 'table-meta');
                if (data.description) meta.appendChild(el('p', 'table-meta-desc', data.description));
                if (data.schema) {
                    const sch = el('span', 'table-meta-schema');
                    sch.append(icon('ph-database'), ' ' + data.schema);
                    meta.appendChild(sch);
                }
                if (data.table_type) {
                    const tt = el('span', 'table-meta-type');
                    tt.append(icon('ph-table'), ' ' + data.table_type);
                    meta.appendChild(tt);
                }
                parts.push(meta);
            }

            // Detect format: enriched (has type/desc) vs old datagrid format
            const columnsObj = data.columns || (data.datagrid && data.datagrid.columns) || {};
            const table = el('table');
            const headRow = el('tr');
            const tbody = el('tbody');
            const addRow = (cells) => {
                const tr = el('tr');
                for (const [cls, text] of cells) tr.appendChild(el('td', cls, text));
                tbody.appendChild(tr);
            };

            if (typeof columnsObj === 'object' && !Array.isArray(columnsObj)) {
                const firstVal = Object.values(columnsObj)[0] || {};

                if (firstVal.type || firstVal.desc) {
                    // Enriched format: { col_name: { type, desc } }
                    for (const h of [t('table.column'), t('table.type'), t('table.description')]) headRow.appendChild(el('th', null, h));
                    for (const [colName, colConfig] of Object.entries(columnsObj)) {
                        addRow([['col-name', colName], ['col-type', colConfig.type || ''], ['col-desc', colConfig.desc || '']]);
                    }
                } else {
                    // Old datagrid format: { col_name: { labels: {en, hu} } }
                    for (const h of [t('table.column'), t('table.label_en'), t('table.label_hu')]) headRow.appendChild(el('th', null, h));
                    for (const [colName, colConfig] of Object.entries(columnsObj)) {
                        addRow([['col-name', colName], ['col-desc', colConfig.labels?.en || colName], ['col-desc', colConfig.labels?.hu || '']]);
                    }
                }
            }

            const thead = el('thead');
            thead.appendChild(headRow);
            table.append(thead, tbody);
            parts.push(table);
            $tableContent.replaceChildren(...parts);

            $tablePanel.classList.remove('hidden');
            $tablePanel.classList.add('visible');
        } catch (err) {
            console.error('Catalog error:', err);
            showPanelError(t('error.catalog', { name: catalogFile }));
        }
    }

    // ── Markdown Doc Panel ──────────────────────────────────────
    async function showDocPanel(docFile) {
        // Support anchor fragments: "jiramntr/security.md#rls-tokens"
        let anchor = null;
        const hashIdx = docFile.indexOf('#');
        if (hashIdx > 0) {
            anchor = docFile.substring(hashIdx + 1);
            docFile = docFile.substring(0, hashIdx);
        }

        try {
            const mdText = await fetch(`docs/${docFile}?v=${Date.now()}`).then(r => {
                if (!r.ok) throw new Error(`${r.status}`);
                return r.text();
            });

            // Strip project prefix and extension: "jiramntr/architecture.md" → "architecture"
            const docName = docFile.split('/').pop().replace('.md', '').replace(/_/g, ' ');
            $tableName.textContent = docName;

            if (window.marked) {
                const box = el('div', 'md-content');
                box.appendChild(document.createRange().createContextualFragment(renderMarkdown(mdText)));
                $tableContent.replaceChildren(box);
            } else {
                $tableContent.replaceChildren(el('pre', 'md-content', mdText));
            }

            $tablePanel.classList.remove('hidden');
            $tablePanel.classList.add('visible');

            // Scroll to anchor heading if specified
            if (anchor) {
                scrollToAnchor(anchor);
            }
        } catch (err) {
            console.error('Doc error:', err);
            showPanelError(t('error.doc', { name: 'docs/' + docFile }));
        }
    }

    // ── Scroll sidebar to anchor heading ─────────────────────────
    function scrollToAnchor(anchor) {
        // marked.js generates heading IDs from text (lowercase, dashes for spaces)
        // Try exact id match first, then case-insensitive search
        const container = $tableContent;
        let target = container.querySelector(`#${CSS.escape(anchor)}`);

        if (!target) {
            // Fallback: find heading whose id contains the anchor
            const headings = container.querySelectorAll('h1, h2, h3, h4, h5, h6');
            for (const h of headings) {
                if (h.id && h.id.includes(anchor)) {
                    target = h;
                    break;
                }
            }
        }

        if (target) {
            // Small delay to ensure panel is visible and laid out
            requestAnimationFrame(() => {
                target.scrollIntoView({ behavior: 'smooth', block: 'start' });
                // Flash-highlight the target heading
                target.classList.add('anchor-highlight');
                target.addEventListener('animationend', () => {
                    target.classList.remove('anchor-highlight');
                }, { once: true });
            });
        }
    }

    function closePanel() {
        $tablePanel.classList.remove('visible');
        $tablePanel.classList.add('hidden');
    }

    // ── TOC Sidebar ─────────────────────────────────────────────
    function toggleTOC() {
        $tocSidebar.classList.toggle('open');
    }

    function buildTOC() {
        const $tree = document.getElementById('toc-tree');
        if (!$tree || !config || !config.layers) return;

        $tree.replaceChildren();

        // Case A: Curated TOC from YAML
        if (config.toc && Array.isArray(config.toc)) {
            renderCuratedTOC($tree);
        } else {
            // Case B: Automatic Drill-down Tree (Fallback)
            renderAutoTOC($tree);
        }

        console.log(`[LookIn] TOC built: ${config.layers.length} layers`);
    }

    function renderCuratedTOC($tree) {
        for (const group of config.toc) {
            const groupTitle = lang === 'hu' && group.group_hu ? group.group_hu : group.group;
            const header = groupHeader(groupTitle, group.icon || 'ph-stack', group.layers.length);

            const container = document.createElement('div');
            container.className = 'toc-group-items';

            for (const layerId of group.layers) {
                const layer = config.layers.find(l => l.id === layerId);
                if (layer) {
                    container.appendChild(createTOCItem(layer));
                }
            }

            header.addEventListener('click', () => {
                container.classList.toggle('collapsed');
                header.setAttribute('aria-expanded', String(!container.classList.contains('collapsed')));
                const chevron = header.querySelector('.toc-group-chevron');
                chevron.className = container.classList.contains('collapsed')
                    ? 'ph ph-caret-right toc-group-chevron'
                    : 'ph ph-caret-down toc-group-chevron';
            });

            $tree.appendChild(header);
            $tree.appendChild(container);
        }
    }

    function groupHeader(title, iconName, count) {
        const header = el('button', 'toc-group-header');
        header.type = 'button';
        header.setAttribute('aria-expanded', 'true');
        header.appendChild(icon('ph-caret-down toc-group-chevron'));
        if (iconName && /^ph-[a-z0-9-]+$/.test(iconName)) header.appendChild(icon(iconName + ' toc-group-icon'));
        header.appendChild(el('span', null, title));
        header.appendChild(el('span', 'toc-group-count', count));
        return header;
    }

    // A source names a palette role (tone), never a colour: the CSS maps the role to a token (G-02).
    const TONES = ['info', 'success', 'warning', 'danger', 'violet', 'teal', 'accent'];
    function sourceTone(sourceId) {
        const src = sourceId && config.sources ? config.sources[sourceId] : null;
        return src && TONES.includes(src.tone) ? src.tone : null;
    }

    function renderAutoTOC($tree) {
        // Build parent→children map from clickRegions drilldown references
        const childMap = {};   // parentId → [childId, ...]
        const hasParent = {};  // childId → true (if referenced as drilldown)
        for (const layer of config.layers) {
            if (!layer.clickRegions) continue;
            for (const region of layer.clickRegions) {
                if (region.drilldown) {
                    if (!childMap[layer.id]) childMap[layer.id] = [];
                    if (!childMap[layer.id].includes(region.drilldown)) {
                        childMap[layer.id].push(region.drilldown);
                    }
                    hasParent[region.drilldown] = true;
                }
            }
        }

        // Root layers = those not referenced as drilldown targets
        const roots = config.layers.filter(l => !hasParent[l.id]);

        for (const root of roots) {
            const children = (childMap[root.id] || [])
                .map(cid => config.layers.find(l => l.id === cid))
                .filter(Boolean);

            if (children.length === 0) {
                $tree.appendChild(createTOCItem(root));
            } else {
                const rootTitle = lang === 'hu' && root.title_hu ? root.title_hu : root.title;
                const header = groupHeader(rootTitle, null, children.length + 1);

                const container = document.createElement('div');
                container.className = 'toc-group-items';

                container.appendChild(createTOCItem(root));

                for (const child of children) {
                    container.appendChild(createTOCItem(child));
                    const subChildren = (childMap[child.id] || [])
                        .map(cid => config.layers.find(l => l.id === cid))
                        .filter(Boolean)
                        .filter(sc => !children.includes(sc));
                    for (const sub of subChildren) {
                        const subItem = createTOCItem(sub);
                        subItem.classList.add('toc-item--sub');
                        container.appendChild(subItem);
                    }
                }

                header.addEventListener('click', () => {
                    container.classList.toggle('collapsed');
                header.setAttribute('aria-expanded', String(!container.classList.contains('collapsed')));
                    const chevron = header.querySelector('.toc-group-chevron');
                    chevron.className = container.classList.contains('collapsed')
                        ? 'ph ph-caret-right toc-group-chevron'
                        : 'ph ph-caret-down toc-group-chevron';
                });

                $tree.appendChild(header);
                $tree.appendChild(container);
            }
        }
    }

    function createTOCItem(layer) {
        const div = document.createElement('button');
        div.type = 'button';
        div.className = 'toc-item';
        div.setAttribute('data-layer-id', layer.id);

        // The glyph is data: the layer's own icon, else its source's (configs/*.yaml, A3)
        const src = layer.source && config.sources ? config.sources[layer.source] : null;
        let iconName = layer.icon || (src && src.icon) || 'ph-file';
        if (!/^ph-[a-z0-9-]+$/.test(iconName)) iconName = 'ph-file';
        const tone = sourceTone(layer.source);
        if (tone) div.dataset.tone = tone;

        const title = lang === 'hu' && layer.title_hu ? layer.title_hu : layer.title;
        div.replaceChildren(icon(iconName + ' toc-item-icon'), el('span', 'toc-item-label', title));

        div.addEventListener('click', (e) => {
            e.stopPropagation();
            navigateTo(layer.id);
        });

        return div;
    }

    function updateTOC(layerId) {
        // Remove active from all
        document.querySelectorAll('.toc-item.toc-active').forEach(el => el.classList.remove('toc-active'));

        // Activate current
        const active = document.querySelector(`.toc-item[data-layer-id="${layerId}"]`);
        if (active) {
            active.classList.add('toc-active');

            // Auto-expand parent group if collapsed
            const group = active.closest('.toc-group-items');
            if (group && group.classList.contains('collapsed')) {
                group.classList.remove('collapsed');
                const header = group.previousElementSibling;
                if (header) {
                    header.setAttribute('aria-expanded', 'true');
                    const chevron = header.querySelector('.toc-group-chevron');
                    if (chevron) chevron.className = 'ph ph-caret-down toc-group-chevron';
                }
            }

            // Scroll into view within TOC
            active.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }

    // ── Auto-generate Mermaid ───────────────────────────────────
    function generateAutoMermaid(layer) {
        let mmd = `graph LR\n`;
        if (layer.nodes) {
            const nodeIds = Object.keys(layer.nodes);
            nodeIds.forEach((id, i) => {
                mmd += `    ${id}["${id}"]\n`;
                if (i > 0) mmd += `    ${nodeIds[i - 1]} --> ${id}\n`;
            });
        }
        return mmd;
    }

    // ── UI Updates ──────────────────────────────────────────────
    function updateTitle() {
        const title = lang === 'hu' && currentLayer.title_hu
            ? currentLayer.title_hu
            : currentLayer.title;
        $title.textContent = title;
    }

    function updateSourceBadge() {
        const src = currentLayer.source && config.sources ? config.sources[currentLayer.source] : null;
        const tone = sourceTone(currentLayer.source);
        if (tone) $sourceBadge.dataset.tone = tone; else delete $sourceBadge.dataset.tone;
        if (src) {
            const iconName = /^ph-[a-z0-9-]+$/.test(src.icon || '') ? src.icon : 'ph-package';
            $sourceBadge.replaceChildren(icon(iconName), ' ' + src.label);
        } else {
            $sourceBadge.replaceChildren(icon('ph-magnifying-glass'), ' LookIn');
        }
    }

    // Re-applies every chrome text and layer title; the switch keeps its glyph (C-05)
    function toggleLang() {
        lang = lang === 'en' ? 'hu' : 'en';
        applyI18n();
        if (currentLayer) {
            updateTitle();
            buildTOC();
            updateTOC(currentLayer.id);
            const img = $diagram.querySelector('.image-layer img');
            if (img) img.alt = (lang === 'hu' && currentLayer.title_hu) ? currentLayer.title_hu : currentLayer.title;
        }
    }

    function escapeHtml(str) {
        if (!str) return '';
        return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    // ── Markdown: marked through an escaping renderer (after pipeline-forge pf-ui md-preview.js) ──
    // A doc is repo-authored but not trusted: a raw HTML token is shown as text, and a link or image
    // whose scheme is not http(s) / mailto loses its target. marked ships no sanitizer.
    function safeUrl(href) {
        try {
            const named = { colon: ':', tab: '\t', newline: '\n' };
            const h = String(href == null ? '' : href)
                .replace(/&#x([0-9a-f]+);?/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
                .replace(/&#(\d+);?/g, (_, n) => String.fromCodePoint(parseInt(n, 10)))
                .replace(/&(colon|tab|newline);/gi, (_, n) => named[n.toLowerCase()])
                .replace(/[\u0000-\u0020\u007f-\u009f]/g, '');
            if (/^[^/?#]*&[A-Za-z]+;/.test(h)) return false;
            const m = h.match(/^([A-Za-z][A-Za-z0-9+.-]*):/);
            if (!m) return true;
            const scheme = m[1].toLowerCase();
            return scheme === 'http' || scheme === 'https' || scheme === 'mailto';
        } catch (e) {
            return false;
        }
    }

    // GitHub's heading slug: lower case, every character that is not a letter, digit, space, - or _
    // dropped, each space a dash; a repeat in the same document gets -1, -2 (UA-X4).
    function headingSlug(raw, seen) {
        const base = String(raw || '').toLowerCase()
            .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '').replace(/ /g, '-');
        let slug = base;
        for (let n = 1; Object.prototype.hasOwnProperty.call(seen, slug); n++) slug = base + '-' + n;
        seen[slug] = true;
        return slug;
    }

    function renderMarkdown(mdText) {
        const m = window.marked;
        const base = m.Renderer.prototype;
        const renderer = new m.Renderer();
        const seen = {};
        // marked v5+ writes no heading id, so the config anchors (doc.md#slug) found nothing (UA-X4).
        renderer.heading = function (text, level, raw) {
            if (text && typeof text === 'object') {
                const tok = text;
                const inner = this.parser.parseInline(tok.tokens);
                return '<h' + tok.depth + ' id="' + escapeHtml(headingSlug(tok.text, seen)) + '">' + inner + '</h' + tok.depth + '>\n';
            }
            return '<h' + level + ' id="' + escapeHtml(headingSlug(raw, seen)) + '">' + text + '</h' + level + '>\n';
        };
        // marked v9 passes (text, …); v13+ passes one token object — accept both.
        renderer.html = function (tok) {
            return escapeHtml(tok && typeof tok === 'object' ? tok.text : tok);
        };
        renderer.link = function (href, title, text) {
            if (href && typeof href === 'object') {
                return safeUrl(href.href) ? base.link.call(this, href) : this.parser.parseInline(href.tokens);
            }
            return safeUrl(href) ? base.link.call(this, href, title, text) : text;
        };
        renderer.image = function (href, title, text) {
            if (href && typeof href === 'object') {
                return safeUrl(href.href) ? base.image.call(this, href) : escapeHtml(href.text || '');
            }
            return safeUrl(href) ? base.image.call(this, href, title, text) : escapeHtml(text || '');
        };
        return m.parse(String(mdText || ''), { renderer: renderer });
    }
    window.lookInMarkdownHtml = renderMarkdown;

    // ── Global navigation API ───────────────────────────────────
    window.lookInNav = function (layerId) {
        const idx = history.indexOf(layerId);
        if (idx >= 0) history = history.slice(0, idx);
        navigateTo(layerId);
    };

    // ── Start ───────────────────────────────────────────────────
    document.addEventListener('DOMContentLoaded', init);
})();
