# PrismDeck — AI Presentation Studio for Anna

**Date:** 2026-12-14  
**Status:** Finalized (Ready for Implementation Planning)  
**Target Platform:** Anna Staging (`https://staging.anna.partners`, Manifest Schema 4, Pure Host API Static SPA)  
**App Name / Slug:** `PrismDeck · 棱镜演示` / `prismdeck` *(locked unless overridden before staging app creation)*

---

## 1. Intent & Why

### Context
This project is an open-ended engineering deliverable for the Anna platform: build, verify, and publish a production-quality AI PPT Anna App on `staging.anna.partners` while demonstrating disciplined usage of the 1,000 CU developer/test quota.

### Competitive Landscape (Recon of 46 Existing PPT Apps on Anna Staging)
An audit of all 72 apps on `staging.anna.partners` (46 PPT-related, including first-party `@anna/anna-deck` and ~30 third-party submissions) revealed:
- **Red Ocean (70% of submissions):** Identical "one prompt → outline → 5 card layouts → PptxGenJS export" clones. Visually flat, text-heavy, prone to preview/export layout mismatch, and visually indistinguishable in the store.
- **Standout Techniques from Top Submissions:**
  - Action-title narrative structure + native editable PowerPoint charts (`@yyc2417/deckcraft`).
  - Cross-slide batch annotation + before/after diff review + `.pptx` theme color extraction (`@shiper-rmh/weekly-slides`).
  - Source-grounded citations and anti-hallucination fact verification (`@lmy/paper2slides`, `@biut4/sprint-brief`).
  - Transparent CU tracking, 2-call core workflow, and polished store screenshots (`@crazyseal/slide-studio`).
  - Zero-CU interactive demo project + multi-source images avoiding expensive default image gen (`@pikafei/anna-deck`).
- **Unclaimed Platform Gaps Across Community Submissions:**
  1. Almost no third-party app leverages **`anna.share.publish`** to publish a live, self-contained interactive presentation URL (`shares.anna.page`).
  2. Almost none offer optional **`anna.web.search`** live fact grounding or **`anna.web.image_search`/`web.image_fetch`** low-cost real visuals.
  3. Almost none use **`anna.files.download`** (host-mediated safe download) properly inside the sandboxed iframe.
  4. None enforce a **Single-Source-of-Truth Coordinate Layout Engine** that guarantees 1:1 parity between the 16:9 canvas preview and the exported `.pptx` with zero text overflow.
  5. Over 70% ship with 0 store screenshots and poor first-impression polish.

### Why PrismDeck Exists
PrismDeck combines the best workflow innovations across the ecosystem with Anna's deepest native Host APIs (`llm.stream`, `llm.catalog`, `web.*`, `image.*`, `storage.*`, `files.*`, `share.*`) into one cohesive, quota-conscious, designer-grade presentation studio that works identically well for **a single-sentence prompt** and **messy multi-format source materials**.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
1. **Zero-Friction Dual Entry:** Works seamlessly from a one-line topic prompt OR pasted notes/uploaded local files (`.md`, `.txt`, `.csv`, `.docx`, `.pdf`, `.pptx`).
2. **1:1 Visual Fidelity (WYSIWYG → Editable `.pptx`):** A single deterministic layout engine computes exact 16:9 coordinates (`13.333 × 7.5 in`) shared by the React/SVG canvas, the PptxGenJS exporter, and the standalone shareable HTML deck. Every exported text box, shape, table, native chart, and speaker note remains 100% editable in PowerPoint, Keynote, and WPS.
3. **Verifiable, Grounded Content:** Action-oriented slide titles (claim-first, not generic labels), optional live web research (`anna.web.search`), and clickable source citations tied to uploaded materials or web snippets—copied automatically into speaker notes.
4. **High-Leverage Editing & Low-CU Iteration:** Outline-first confirmation, direct inline editing on canvas, real-time zero-CU layout linter (overflow/density checks), and **Cross-Slide Batch Annotations + Visual Diff** (batch multiple slide revisions into a single LLM call).
5. **Full Anna Native Delivery:** Host-mediated `.pptx` download (`anna.files.download`), one-click public interactive web deck (`anna.share.publish`), and in-app fullscreen presenter mode (`browser_permissions: ["fullscreen"]`).
6. **Textbook CU Discipline:** Built-in zero-CU interactive demo deck, live CU usage ledger, pre-call cost transparency for image/web calls, `thinking: false` default on structured generation, and mock-driven local development (`--llm mock`) keeping dev/test quota usage minimal.

### Non-Goals
- **No custom Executa plugin:** Pure `static-spa` Host API bundle so the app runs instantly on any user's Anna dashboard without requiring an online local/cloud Agent process or developer-paid API keys.
- **No free-form vector drawing tool (Figma/Keynote clone):** Users edit structured content, reorder items, pick layouts/themes/densities, edit chart data, and adjust images; we do not build arbitrary freehand shape drawing or pixel-dragging of every node.
- **No video/music/TTS generation in v1:** Avoids high-CU media traps (16–233 CU) that distract from core slide quality.
- **No mobile-shell declaration (`form_factors: ["desktop"]`):** The studio workspace targets desktop windows cleanly; however, the **published `share.publish` web deck** is fully responsive for mobile vertical/landscape reading.

### Anti-Goals (What Would Make This Fail Even If It Works)
- **Broken or ugly `.pptx` output** (overlapping text boxes, truncated titles, rasterized non-editable slide images, corrupted charts).
- **Burning excessive CU** (e.g., auto-generating 8 expensive AI images per deck, triggering hidden reasoning tokens on JSON calls, or making 10 separate LLM calls during generation/testing).
- **Broken iframe downloads or broken CSP** (blocked R2 image fetches, blocked `PUT` to presigned URLs, or blocked `<a download>` inside sandboxed iframe).
- **Hallucinated numbers when source data is provided** (must strictly cite or warn on unverified figures).

---

## 3. Platform Constraints

| Constraint | Impact on Design |
|---|---|
| **Sandboxed `<iframe>` (no `localStorage`, no top-level download)** | All persistence uses `anna.storage.*` (APS KV) and `anna.files.*` (APS R2). File downloads MUST use `anna.files.download`. |
| **Strict Per-Bundle CSP** | Manifest declares `ui.csp_overrides` allowing `"img-src": ["'self'", "data:", "blob:", "https:"]` and `"connect-src": ["'self'", "https:"]` so direct browser PUT/GET to R2 presigned URLs work. Zero external CDN scripts/fonts required at runtime (bundle all JS/CSS/icons locally). |
| **Public Share Sandbox (`connect-src 'none'`)** | `anna.share.publish` renders the shared deck in an opaque-origin iframe with `connect-src 'none'`. Therefore, the published HTML deck MUST inline all viewer CSS/JS and bundle all slide images as relative snapshot files in `paths[]` (or embedded SVG/data URIs), with zero runtime network requests. |
| **Image Durability & Unified Asset Storage** | *(Builder review call)* All deck images—local uploads, `anna.web.image_fetch` results, and `anna.image.generate` outputs—are persisted as durable APS objects (`assets/<deckId>/<assetId>.<ext>`) via `anna.files.*`. For `image.generate`, the app immediately copies the freshly presigned image into APS `files.*` (retaining `r2Key` only as fallback if APS copy fails via `anna.image.resign`). This prevents 7-day image expiration and lets `share.publish` reference slide images directly from `files.*` without re-uploading. |
| **LLM Output Caps & Thinking Tokens** | `llm.complete` sync cap is 8,192 tokens; `llm.stream` cap is 65,536 tokens. Always pass `thinking: false` on structured JSON calls to prevent hidden reasoning tokens from eating `maxTokens` or inflating CU. |
| **APS KV Key/Size Limits** | Store deck index in `decks/index` and each deck separately under `decks/<deckId>` (keeping each KV row lean; heavy binary images/exports live in `files.*`, never base64-bloated inside KV). |
| **Theme & Locale Integration** | Subscribe to `anna.onThemeChange` (`data-theme="light"|"dark"`) and `anna.onLocaleChange` (`zh-CN` / `en`) on connect, with `prefers-color-scheme` / `navigator.language` fallback. |
| **Bundle Quota** | Total static SPA bundle ≤ 50 MB, < 200 files (Vite build with clean chunking targets ~1.5–3 MB total across ~10–15 files). |

---

## 4. Approaches Considered

| Approach | Summary | Trade-offs | Decision |
|---|---|---|---|
| **A. Unified Single-Source Studio (Selected)** | Dual entry (topic or docs/PPTX) + optional web grounding → 2-call outline/stream generation → 1:1 coordinate layout engine with native editable charts, cross-slide batch annotation diff, budget-guarded visuals → `.pptx` (`files.download`) + live public deck (`share.publish`) + fullscreen presenter. | Higher upfront architecture rigor for the shared layout engine & chart serializer, but delivers unmatched fidelity, lowest CU cost per deck, and uses Anna's full native API surface. | **Selected** |
| **B. Free-Form HTML/CSS Visual Slides** | Gamma-style free HTML/CSS generated per slide by LLM, prioritizing web visual flair over PPTX fidelity. | High token cost per deck; `.pptx` export degrades into uneditable screenshots or fragile DOM-to-PPTX conversion. | Rejected |
| **C. Narrow Vertical Brief Generator** | Exclusively targets "project notes + CSV → executive weekly report". | Strong niche story, but weak first impression if evaluators test with general single-sentence prompts. | Rejected |

---

## 5. Product & Interaction Design

### 5.1 Workspace Navigation & Core User Flows

The app uses a clean, focused **Linear/Keynote-inspired studio interface** (high-contrast, generous breathing room, light/dark sync with Anna host, bilingual Chinese/English UI).

#### State 1: Home / Creation Hub (No Active Deck or "New Deck")
- **Instant Zero-CU Demo Banner:** One-click **"加载交互示例 / Load Interactive Demo"** button loads a rich pre-built 7-slide showcase deck (covering KPI cards, native bar/line charts, comparison table, timeline, source citations, and speaker notes) with **0 CU spent**, letting anyone immediately test editing, theme switching, layout linting, batch diff simulation, fullscreen presenting, `.pptx` export, and `share.publish`.
- **Creation Composer:**
  - Prompt textarea: enter a 1-sentence topic OR paste raw notes/markdown/transcripts.
  - **File Dropzone (Client-Side Parsing, 0 CU):** Drop `.md`, `.txt`, `.csv`, `.docx`, `.pdf`, or existing `.pptx` (extracts text chunks with page/section anchors AND optionally extracts theme palette from `.pptx`!).
  - Compact controls row:
    - **Slide Count:** 5 / 8 / 10 / 12 slides (default 8)
    - **Audience / Scenario:** Executive Report / Product Pitch / Tech & Academic Talk / Project Review / General
    - **Density Mode:** `Presenting` (default, balanced) | `Big & Bold` (keynote, minimal text) | `Reading` (detailed)
    - **Language:** Auto / 中文 / English
    - **Live Web Research Toggle (`anna.web.search`):** Off by default (shows estimated ~0.5–14 CU badge when enabled; fetches up to 6 verified web snippets before outlining).
    - **Visual Theme Selector:** 6 curated palettes + optional "Extract from uploaded `.pptx`/Logo".
- **Recent Decks Shelf:** Persisted per-user in `anna.storage.*` (`decks/index`), with rename, duplicate, delete, and last-modified timestamp.
- **Host-Agent Handoff (`entry_payload`, `single_instance: true`):** *(Builder review call)* Receiving `payload.topic` (or `payload.notes`) from `open_app_view` / `update_app_view` **never auto-spends CU**. On cold start with no active deck, it pre-fills the Creation Composer and waits for user confirmation. If a deck is already open in the Studio, it displays a non-destructive top banner (*"Anna suggested a new deck: `<topic>`"* with **Start New** / **Dismiss**) so unsaved edits are never clobbered.

#### State 2: Outline Review (Step 1 of 2 — Before Full Generation)
- Triggered by **1 lightweight `anna.llm.complete`** call (`thinking: false`, `maxTokens: 2048`).
- Shows the deck's **Narrative Arc** and an editable card list of slides:
  - Each slide card shows: **Action Title** (a concrete claim, not "Overview"), **Recommended Layout Type**, **Key Evidence / Bullet Plan**, **Chart Suggestion** (if quantitative data exists), and **Source Ref IDs** (if grounded in uploaded docs or web search).
  - User can inline-edit titles/notes, change layout type, add/delete/reorder slides, or toggle "Include Chart".
  - Footer shows: **"Step 1 spent X CU · Confirm & Generate Full Deck"** (prevents wasting full-deck tokens on the wrong outline).

#### State 3: Slide Studio Workbench (3-Pane Layout)
- **Top Bar:**
  - Deck title (inline editable) · Back to Decks
  - Quick Theme & Density switcher (instant, 0 CU, live re-layout)
  - **Layout Health Badge** (e.g., `✓ 0 issues` or `⚠ 2 overflow warnings` — clicking jumps to slide or offers 1-click Auto-Fit)
  - **CU Ledger Pill** (session CU spent + remaining CU from `llm.catalog`, expandable breakdown by call)
  - Primary Action Group: **Present** (Fullscreen) · **Share Link** (`anna.share.publish`) · **Export `.pptx`** (`anna.files.download`)
- **Left Rail (Slide Navigator, ~200px):**
  - Live scaled 16:9 mini-previews of every slide, showing badge indicators for: Chart present, Source citations count, Pending annotations count, Overflow warning.
  - Drag/button reorder, add slide, duplicate slide, delete slide.
- **Center Stage (16:9 Live Canvas + Speaker Notes Drawer):**
  - Renders the active slide at exact 16:9 aspect ratio using the **Shared Layout Engine** (SVG + positioned text layers matching PptxGenJS geometry 1:1).
  - **Direct Manipulation:** Click any title, subtitle, bullet, metric value/label, table cell, or chart data point to edit directly; no AI call required.
  - **Source Grounding Strip:** When a slide has citations (`[S1]`, `[W2]`), hovering/clicking opens a clean popover showing the exact source excerpt or web URL.
  - Collapsible **Speaker Notes & Estimated Speaking Time** drawer below canvas (word-count based duration estimate, e.g., `~45s · Total 6m 20s`).
- **Right Inspector (3 Focused Tabs, ~300px):**
  1. **Layout & Style (0 CU):** Switch among 9 slide layouts (preserving content smartly), toggle density (`Big & Bold` / `Presenting` / `Reading`), edit chart type & data table, manage slide image (Local upload 0 CU / Image URL 0 CU / Web Image Search via `anna.web.image_search` + `web.image_fetch` ~1 CU / AI Image Gen via `anna.image.generate` with catalog model & CU badge).
  2. **AI Refine & Batch Annotations:**
     - **Quick Single-Slide Actions:** Concise / Expand / Executive Tone / Add Takeaway / Regenerate Slide (1 targeted call).
     - **Cross-Slide Batch Annotations Queue (Flagship Feature):** User adds pin-point notes across multiple slides (e.g., Slide 2: *"Tone down claim, focus on Q3 retention"*; Slide 5: *"Turn bullets into a 3-column comparison"*). Clicking **"Apply All N Annotations (1 AI Call)"** sends only the annotated slides + notes in **one batched `llm.complete` call**, then opens a **Side-by-Side Visual Diff Modal** where each slide's before/after changes can be inspected and individually Accepted or Rejected!
  3. **Design & Linter (0 CU):** 6 built-in themes + custom accent/brand color extractor (from uploaded Logo image or `.pptx` theme XML) + live Slide Linter checklist (overflow risk, word density, generic title detector, contrast check, missing citation warning) with 1-click deterministic fixes.

#### State 4: Fullscreen Presenter Mode & Public Share Deck
- **In-App Presenter Mode:** Requests browser fullscreen (`ui.browser_permissions: ["fullscreen"]`, gracefully falls back to in-window theater mode if restricted). Supports `←`/`→`/`Space` navigation, slide progress bar, elapsed timer, and toggleable speaker notes overlay.
- **Public Share Link (`anna.share.publish`):**
  - Generates a single self-contained `index.html` (plus any local/AI slide images bundled as relative files under `shares/<deckId>/...`) uploaded to APS `files.*`, then publishes via `anna.share.publish`.
  - Features: zero external CDN dependencies (respects `connect-src 'none'`), keyboard & swipe navigation, 16:9 desktop presentation view + clean stacked mobile reading view, optional speaker-notes drawer, and OG thumbnail (`thumbnail_path`) rendered via HTML Canvas.
  - Supports **Republish** (same URL, bumped version via `pub_id`) and **Revoke** from a Share Management dialog.

---

### 5.2 Slide AST & Single-Source-of-Truth Layout Engine

#### Canonical Data Model (`Deck` / `Slide`)
Every slide is represented as a strict, compact TypeScript schema (`SlideAST`):
- **9 Curated Layouts:**
  1. `cover`: Hero title, subtitle, metadata/date/author, optional right/background visual accent.
  2. `section`: Chapter divider with large index number, section title, and lead-in takeaway.
  3. `bullets`: Action title + structured bullet points (with optional bold lead-ins) + optional callout strip.
  4. `two-column`: Side-by-side comparison or narrative-vs-evidence columns with distinct headers.
  5. `metrics`: 2–4 KPI stat cards (big figure, delta badge, concise explanation) + bottom synthesis takeaway.
  6. `timeline`: 3–5 sequential milestone/process nodes with connecting horizontal track.
  7. `chart`: Native data visualization (`bar` | `line` | `doughnut`) paired with an insight commentary column.
  8. `table`: Clean structured comparison matrix (up to 5 columns × 6 rows) with highlighted header/key column.
  9. `image-split`: 55/45 split combining high-impact visual (SVG/photo/AI image with caption & source badge) and crisp talking points.

- **Shared Geometry Contract (`13.333 × 7.5 in`, 16:9 Widescreen):**
  - Every layout function `computeSlideLayout(slide, theme, density) -> LayoutBox[]` lives in `src/domain/layout/` and outputs exact normalized boxes in inches (`x, y, w, h`), typography (`fontSizePt`, `fontWeight`, `lineHeight`, `align`), colors, and primitive shapes (`rect`, `line`, `text`, `table`, `chart`, `image`).
  - **Canvas Renderer** maps `1 inch → scale px` directly from `LayoutBox[]`.
  - **PPTX Exporter (`pptxgenjs`)** iterates the **exact same `LayoutBox[]`** directly into `slide.addText`, `slide.addShape`, `slide.addTable`, `slide.addChart`, and `slide.addImage`!
  - **Share HTML Serializer** emits a lightweight HTML/SVG representation driven by the **exact same `LayoutBox[]`**, guaranteeing 1:1 visual parity across all three surfaces.

- **Deterministic Overflow Protection & Slide Linter (`src/domain/linter/`):**
  - Estimates rendered line count using CJK (width ~1.0em) and Latin (width ~0.55em) character metrics against each box's `(w, h, fontSizePt)`.
  - **Auto-Fit:** Gently steps down font size within readable floor bounds (never below 11pt body / 20pt title) or flags an overflow warning in the Linter before export.
  - **Quality Checks (0 CU):** Detects generic titles (e.g., "目录", "背景", "Overview", "Introduction" without a claim), excessive word count for current density, missing chart labels, or ungrounded numeric claims when source materials exist.

#### 6 Curated Design Themes + Brand Color Extraction
1. **Swiss Editorial** (Crisp warm alabaster `#FAFAF8`, deep ink `#111318`, vermilion accent `#D94826`)
2. **Executive Slate** (Pure white `#FFFFFF`, navy `#0F2744`, steel blue `#2563EB`)
3. **Obsidian Tech** (Deep carbon `#0D1117`, crisp frost `#F0F6FC`, electric cyan/indigo `#38BDF8`)
4. **Forest Monograph** (Soft ivory `#F7F6F2`, pine `#14362B`, sage gold `#B08938`)
5. **Studio Warmth** (Sandstone `#FAF5EE`, espresso `#231B15`, terracotta `#C85A32`)
6. **Academic Paper** (Clean paper `#FCFCFD`, charcoal `#1F2937`, burgundy `#8B1E3F`)
- **Custom Brand Extractor (0 CU):** Upload a company Logo (Canvas k-means/dominant color extraction with WCAG AA contrast auto-pairing) OR upload an existing `.pptx` (parses `ppt/theme/theme1.xml` `a:clrScheme` via `jszip`) to generate a custom 7th theme instantly!

---

### 5.3 AI Pipeline & Quota Governance

#### Core LLM Strategy (2 Calls Total for a Full Deck)
1. **Optional Web Grounding (`anna.web.search`):** Only when user enables toggle. Runs 1–2 concise queries (`max_results: 6`, `search_depth: "basic"`), builds compact numbered source catalog `[W1]..[W6]`.
2. **Call 1 — Outline Generation (`anna.llm.complete`):**
   - `thinking: false`, `maxTokens: 2048`, `temperature: 0.4`.
   - Prompt enforces: claim-based action titles, varied layout mix (never 3 identical consecutive layouts), quantitative data routed to `chart`/`metrics`, source IDs `[S#]`/`[W#]` attached when source chunks exist.
   - Strict JSON parser with automatic markdown-fence stripping & schema repair.
3. **Call 2 — Full Deck Generation (`anna.llm.stream`):**
   - `thinking: false`, `maxTokens: 12000` (clamped dynamically by remaining CU if needed), streams slide JSON incrementally using NDJSON / slide-delimited JSON so slides **paint live one-by-one** on the canvas as they arrive!
   - If `stopReason === "maxTokens"`, offers 1-click "Continue Remaining Slides" without re-generating already completed slides.
4. **Call 3+ (On-Demand Only) — Cross-Slide Batch Revision (`anna.llm.complete`):**
   - Sends only the target slides + user annotations + deck theme/style summary in 1 batched call; returns patched slide objects for visual Diff review.

#### Visual Asset Engine & CU Safeguards
- **Tier 0 (Default, 0 CU):** Native SVG charts, structured KPI cards, timelines, and crisp typography—decks look complete and executive-ready with zero image calls.
- **Tier 1 (0 CU):** Local image upload (persisted directly into APS `files.*`) or direct external image URL. *(Builder review call on CORS)* Direct external URLs preview at 0 CU; during `.pptx` export or `share.publish` (`connect-src 'none'`), the app attempts browser `fetch()` at 0 CU first—if third-party CORS blocks byte extraction, the UI explicitly warns the user and offers either 1-click server-side import via `anna.web.image_fetch` (~1 CU) or exporting without that external image (never silently billing, never crashing export).
- **Tier 2 (~1–2 CU):** Web Image Search (`anna.web.image_search` → user picks thumbnail → `anna.web.image_fetch` persists directly to APS `files.*`).
- **Tier 3 (Opt-In AI Generation):** Queries `anna.llm.catalog({ serviceType: 'image_gen' })` at runtime, displays exact model CU price before clicking (defaulting to the most economical available option such as `gpt-image-2` `1024x768` `quality: "low"` at 1 CU or `medium` at 7 CU, falling back cleanly if model availability differs on staging). Immediately copies the generated image into durable APS `files.*` (`apsPath`) so decks never break after the 7-day transient R2 TTL, keeping `r2Key` + `anna.image.resign` as fallback.

#### Quota Transparency & Error Resilience
- Every AI/Web/Image call logs `{ timestamp, action, model, inputTokens, outputTokens, quotaConsumed }` to an in-memory & session CU Ledger displayed in the Top Bar.
- Graceful error handling for `APP_QUOTA_EXCEEDED` (surfaces `requiredCu` vs `remainingCu`, offers retrying with lower `maxTokens` or continuing in offline edit mode), `llm_disabled` (dev `--no-llm`), and `rate_limited`.
- **No blind automatic retries** on paid LLM/Image calls to prevent accidental double-charging.

---

## 6. Technical Architecture

Following Clean Architecture adapted for a pure frontend SPA (**business logic inside, platform I/O & UI outside, dependencies pointing inward**):

```
annaPPT/
├── manifest.json                 # Anna App Schema 4 manifest
├── app.json                      # Store listing metadata
├── package.json                  # Vite + React 19 + TS + Tailwind v4 + Vitest
├── fixtures/
│   └── mock-llm.jsonl            # Deterministic zero-CU fixtures for `anna-app dev --llm mock`
├── src/
│   ├── domain/                   # PURE BUSINESS LOGIC (zero React, zero Anna SDK, 100% unit-testable)
│   │   ├── schema/               # Deck, SlideAST, Theme, Citation, Annotation, Diff types & validators
│   │   ├── layout/               # Single-Source-of-Truth 16:9 coordinate engine (9 layouts + auto-fit)
│   │   ├── linter/               # Overflow metrics, title claim checks, density & contrast linter
│   │   ├── prompts/              # Prompt builders + robust NDJSON/JSON parsers + citation mapper
│   │   ├── diff/                 # Slide-level & field-level diff computation + selective apply
│   │   ├── theme/                # 6 curated themes + WCAG contrast helper + brand palette builder
│   │   ├── demo/                 # Built-in zero-CU interactive showcase deck (bilingual zh/en)
│   │   └── export/               # Pure serializers: LayoutBox[] -> PptxGenJS spec & Share HTML builder
│   ├── ports/                    # Lightweight TypeScript interfaces for external dependencies
│   │   ├── hostPort.ts           # LLM, Web, Image, Storage, Files, Share, Window, Theme/Locale contract
│   │   └── fileParserPort.ts     # Document & PPTX extraction contract
│   ├── adapters/                 # EXTERNAL I/O & PLATFORM INTEGRATIONS
│   │   ├── annaHostAdapter.ts    # Real AnnaAppRuntime SDK adapter (`/static/anna-apps/_sdk/latest/index.js`)
│   │   ├── standaloneAdapter.ts  # Fallback adapter when running raw Vite dev outside Anna harness
│   │   ├── pptxExporter.ts       # PptxGenJS execution + image fetch -> APS files.upload + files.download
│   │   ├── sharePublisher.ts     # Upload HTML + assets to APS files.* -> anna.share.publish
│   │   └── fileParsers.ts        # Client-side parsers: md/txt/csv, docx/pptx (jszip XML), pdf (pdfjs-dist)
│   └── ui/                       # REACT PRESENTATION LAYER
│       ├── i18n/                 # zh-CN / en UI dictionary synced with anna.onLocaleChange
│       ├── state/                # Deck store, undo/redo stack, CU ledger, annotation queue
│       ├── components/
│       │   ├── SlideCanvas.tsx   # Renders LayoutBox[] (text, shapes, native SVG charts, images, inline edit)
│       │   ├── ChartSvg.tsx      # Crisp SVG bar / line / doughnut renderer matching PPTX chart colors
│       │   ├── CreationHub.tsx   # Prompt + file dropzone + web toggle + demo launcher + recent decks
│       │   ├── OutlineEditor.tsx # Step-1 narrative & slide plan review
│       │   ├── StudioWorkbench.tsx # 3-pane editor (thumbs, canvas+notes, inspector)
│       │   ├── BatchDiffModal.tsx  # Side-by-side before/after diff for batch annotations
│       │   ├── ImagePickerModal.tsx # Local upload / URL / Web image search / AI image gen with CU price
│       │   ├── PresenterView.tsx # Fullscreen presentation + timer + speaker notes
│       │   └── ShareModal.tsx    # Publish / republish / copy / revoke public share links
│       └── App.tsx               # Composition root (binds annaHostAdapter & renders routes)
├── bundle/                       # Vite production output (uploaded via `anna-app apps push`)
└── tests/                        # Vitest unit tests + `@anna-ai/cli/test` mountBundle smoke tests
```

### Manifest Specification (`manifest.json`, Schema 4)
```json
{
  "schema": 4,
  "required_executas": [],
  "optional_executas": [],
  "tags": ["ppt", "slides", "presentation", "ai", "pptx", "deck"],
  "system_prompt_addendum": "When the user wants to create, edit, refine, or present a slide deck or PPT, open PrismDeck via open_app_view(view='studio', payload={topic: ...}) so they can work visually in the studio.",
  "ui": {
    "bundle": {
      "format": "static-spa",
      "entry": "index.html",
      "external_origins": []
    },
    "views": [
      {
        "name": "studio",
        "title": "PrismDeck",
        "default": true,
        "default_size": { "w": 1280, "h": 820 },
        "min_size": { "w": 900, "h": 600 },
        "resizable": true,
        "movable": true,
        "single_instance": true
      }
    ],
    "host_api": {
      "share": true
    },
    "browser_permissions": ["fullscreen"],
    "csp_overrides": {
      "img-src": ["'self'", "data:", "blob:", "https:"],
      "connect-src": ["'self'", "https:"]
    },
    "form_factors": ["desktop"]
  }
}
```
*Note on SDK loading in Vite:* `/static/anna-apps/_sdk/latest/index.js` is served by the Anna host at runtime, so Vite marks it as an external ES module import (`rollupOptions.external: ["/static/anna-apps/_sdk/latest/index.js"]`), with a graceful dynamic fallback to `standaloneAdapter` when opened outside an Anna iframe.

---

## 7. Verification, Quota Budget & Release Strategy

### Delivery Phases & Boundaries
- **Phase 1 — Local Build, Unit Tests & Mock Harness Verification (0 CU):** Full implementation of the SPA bundle, domain unit tests (Vitest), and local end-to-end verification under `anna-app dev --llm mock`. Requires no staging account yet.
- **Phases 2–4 — Real-LLM Calibration, Staging Draft Test, Store Polish & Review Submission (Target < 60 CU Total Out of 1,000 CU):** Executed once the user has registered on `staging.anna.partners`, activated Verified Developer status, confirmed the immutable `slug`, and logged in via `anna-app login --host https://staging.anna.partners`.
  - **Phase 2 (~15–25 CU):** 2–3 end-to-end runs via `anna-app dev --llm real` verifying outline JSON reliability, streaming slide parsing, web grounding (`web.search`), and 1 batch annotation diff.
  - **Phase 3 (~20–30 CU):** `anna-app apps push` → install `0.0.0-draft` on `staging.anna.partners` → test 1 full deck generation, 1 economical image call (`gpt-image-2` low / `web.image_fetch`), `.pptx` download via `anna.files.download` (verify in Keynote/PowerPoint/WPS), `anna.share.publish` public link opening in an incognito browser, and persistence across reload.
  - **Phase 4 (0 CU):** Capture 6 crisp screenshots from the live studio, upload custom SVG/PNG logo, run `anna-app validate --strict`, push clean GitHub repo, cut `v1.0.0`, and `anna-app apps submit-review`.

---

## 8. Left to the Builder (Implementation Details)
- Exact Tailwind token values, micro-animations, keyboard shortcuts (`Cmd/Ctrl+Z` undo/redo, arrow slide switching), and icon selection (`lucide-react`).
- **PDF Parsing Strategy:** Use main-thread text extraction (no external Web Worker URL) to stay 100% CSP-compliant inside Anna's sandboxed iframe and keep bundle size lean; if a PDF is scanned/encrypted or yields no text, show a clear inline message inviting the user to paste key excerpts instead.
- Exact chunking budget for long uploaded documents (e.g., extracting top headings + tables + key paragraphs up to ~12,000 chars with stable `[S1]..[Sn]` paragraph IDs so input token costs stay predictable).
- Handling edge cases when `anna.llm.catalog` returns no `gpt-image-2` (automatically pick lowest-CU available image model from catalog).
