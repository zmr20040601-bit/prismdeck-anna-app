# PrismDeck Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build, test, and publish `PrismDeck · 棱镜演示` (`prismdeck`), a pure Host API static-SPA AI presentation studio for Anna Staging (`https://staging.anna.partners`), featuring a single-source-of-truth 16:9 coordinate layout engine, native editable `.pptx` charts, source grounding, cross-slide batch annotation diff, transparent CU governance, and one-click `anna.share.publish` public web decks.

**Architecture:** Clean Architecture adapted for a browser SPA—pure domain logic (`src/domain/`) owns SlideAST schemas, 16:9 inch-grid layout math, overflow linting, prompt/stream parsing, diffing, and export serialization with zero React or Anna SDK imports. Thin ports (`src/ports/`) and adapters (`src/adapters/`) handle Anna Host API RPCs, APS storage/files, PptxGenJS export, `share.publish`, and client-side file parsing, while React + Tailwind (`src/ui/`) renders the workspace and binds everything in `src/ui/App.tsx`.

**Tech Stack:** Vite 6, React 19, TypeScript 5, Tailwind CSS v4, `pptxgenjs`, `jszip`, `lucide-react`, Vitest, `@anna-ai/cli` (`anna-app`).

**Spec:** [docs/superpowers/specs/2026-12-14-prismdeck-ai-ppt-design.md](../specs/2026-12-14-prismdeck-ai-ppt-design.md) · **PRD:** [docs/PRD.md](../../PRD.md)

## Global Constraints

- Manifest schema MUST be `4`, `required_executas: []`, `optional_executas: []`, `ui.bundle.format: "static-spa"`, `ui.host_api: { "share": true }`, `ui.browser_permissions: ["fullscreen"]`, `ui.form_factors: ["desktop"]`, and `ui.csp_overrides` MUST include `"img-src": ["'self'", "data:", "blob:", "https:"]` and `"connect-src": ["'self'", "https:"]`.
- Zero `localStorage` reliance for persisted decks; all user decks persist in `anna.storage.*` (`decks/index`, `decks/<deckId>`), and all binary images/exports persist in `anna.files.*`.
- Bundle MUST stay ≤ 50 MB and < 200 files, with zero runtime external CDN scripts/fonts.
- Anna SDK is loaded exclusively as external ESM `"/static/anna-apps/_sdk/latest/index.js"` (marked external in Vite) with a standalone fallback outside an Anna iframe.
- All structured LLM calls (`llm.complete` / `llm.stream`) MUST explicitly pass `thinking: false`, never auto-retry paid calls on failure, and never auto-spend CU upon receiving `entry_payload`.
- Published `anna.share.publish` HTML snapshots run under `connect-src 'none'` and MUST inline all viewer CSS/JS and bundle slide images as relative snapshot paths or data URIs.
- Downloads inside the iframe MUST go through `anna.files.upload_init` → R2 PUT → `anna.files.upload_finalize` → `anna.files.download`.
- Total real staging CU spend across Phases 2–4 MUST stay < 60 CU out of the 1,000 CU budget; Phase 1 MUST spend 0 CU.

## Review Focus

The five failure modes most likely to bite real users—each pinned to a dedicated test in its owning task:
1. **Truncated or malformed LLM JSON / fenced markdown / `stopReason === "maxTokens"` mid-stream** → Parser must salvage all complete slides emitted so far, strip markdown fences, never crash the canvas, and expose a resumable `remainingIndices` list (pinned in Task 4).
2. **Long CJK + Latin mixed text overflowing 16:9 boxes in both preview and `.pptx`** → Layout engine must compute CJK (1.0em) vs Latin (0.55em) widths, step down font size to safe floors (≥ 11pt body / ≥ 20pt title), and emit structured overflow warnings when content still exceeds bounds (pinned in Task 3).
3. **Third-party external image URL blocked by CORS during `.pptx` export or `share.publish`** → Exporter/publisher must detect CORS fetch failure cleanly without crashing, return a structured `corsBlockedSlides` result so UI can offer 1-click `web.image_fetch` (~1 CU) or skip-image export (pinned in Task 6).
4. **Encrypted/scanned PDF or malformed `.pptx`/`.docx` uploaded by user** → Parser must never throw uncaught errors; it returns a typed `ParseResult` with actionable localized fallback guidance when text extraction yields empty content (pinned in Task 5).
5. **Re-invocation via `open_app_view(view='studio', payload={topic})` while user is mid-edit under `single_instance: true`** → App must never discard active unsaved edits and never auto-trigger paid LLM calls; it must surface a non-destructive banner instead (pinned in Task 8).

---

## File Structure Map

```
annaPPT/
├── manifest.json                         # Anna Schema 4 manifest
├── app.json                              # Store listing metadata (name, slug, category, tagline)
├── index.html                            # Vite entry HTML
├── package.json                          # Dependencies & scripts (dev, build, test, validate)
├── tsconfig.json                         # Strict TypeScript config
├── vite.config.ts                        # Builds to bundle/, externalizes Anna SDK
├── fixtures/
│   └── mock-llm.jsonl                    # Deterministic zero-CU mock replies for `anna-app dev --llm mock`
├── src/
│   ├── main.tsx                          # React entrypoint
│   ├── styles.css                        # Tailwind v4 + light/dark CSS tokens (`[data-theme]`)
│   ├── domain/
│   │   ├── schema/deck.ts                # Deck, SlideAST (9 layouts), ChartData, Citation, Annotation, Theme types + validation
│   │   ├── theme/themes.ts               # 6 curated themes + WCAG contrast + Logo/PPTX brand palette builder
│   │   ├── demo/demoDeck.ts              # Bilingual (zh-CN / en) 7-slide zero-CU interactive demo deck
│   │   ├── layout/engine.ts              # Single-Source-of-Truth 16:9 (13.333×7.5 in) LayoutBox[] engine + auto-fit
│   │   ├── linter/linter.ts              # Overflow, generic title, density, contrast, citation linter + 1-click auto-fix
│   │   ├── prompts/prompts.ts            # Outline, stream-deck, single-slide, batch-annotation prompts & NDJSON/JSON parsers
│   │   ├── diff/diff.ts                  # Slide/field diff engine + selective accept/reject application
│   │   └── export/shareHtml.ts           # Pure self-contained HTML/CSS/JS share viewer serializer (`connect-src 'none'`)
│   ├── ports/
│   │   ├── hostPort.ts                   # HostPort interface (LLM, Web, Image, Storage, Files, Share, Window, Theme/Locale)
│   │   └── fileParserPort.ts             # SourceDocument & ParseResult interfaces
│   ├── adapters/
│   │   ├── annaHostAdapter.ts            # Production AnnaAppRuntime SDK adapter + APS image persistence
│   │   ├── standaloneAdapter.ts          # In-memory browser fallback for raw Vite dev / tests
│   │   ├── fileParsers.ts                # `.md/.txt/.csv/.docx/.pptx/.pdf` parsers + `.pptx` clrScheme extractor
│   │   ├── pptxExporter.ts               # LayoutBox[] -> PptxGenJS (.pptx) builder + CORS detection + APS files.download
│   │   └── sharePublisher.ts             # Uploads HTML + image assets to APS files.* + calls anna.share.publish
│   └── ui/
│       ├── i18n/strings.ts               # zh-CN / en UI copy dictionary
│       ├── state/useDeckStore.ts         # Deck state, undo/redo, APS autosave, CU ledger, annotation queue
│       ├── components/
│       │   ├── ChartSvg.tsx              # SVG bar / line / doughnut renderer matching PPTX geometry & palette
│       │   ├── SlideCanvas.tsx           # 16:9 LayoutBox[] renderer with direct inline editing & citation popovers
│       │   ├── CreationHub.tsx           # Prompt, file dropzone, web toggle, theme picker, demo button, recent decks
│       │   ├── OutlineEditor.tsx         # Step-1 action-title outline editor (reorder/add/delete/layout/chart toggles)
│       │   ├── StudioWorkbench.tsx       # 3-pane studio (navigator, canvas+speaker notes, 3-tab inspector, top bar)
│       │   ├── BatchDiffModal.tsx        # Side-by-side visual diff modal for batched cross-slide annotations
│       │   ├── ImagePickerModal.tsx      # Local upload / URL / Web image search / AI image gen (with catalog CU price)
│       │   ├── PresenterView.tsx         # Fullscreen presenter mode + timer + keyboard nav + speaker notes
│       │   └── ShareModal.tsx            # Publish / republish / copy / revoke public share URLs
│       └── App.tsx                       # Composition root + host handoff banner + error boundaries
└── tests/
    ├── domain/schemaAndTheme.test.ts
    ├── domain/layoutAndLinter.test.ts
    ├── domain/promptsAndDiff.test.ts
    ├── adapters/fileParsers.test.ts
    ├── adapters/exportAndShare.test.ts
    ├── ui/appHandoff.test.tsx
    └── integration/bundle.smoke.test.ts
```

---

### Task 1: Project Scaffold, Anna Schema 4 Manifest & Zero-CU Mock Harness

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/styles.css`
- Create: `manifest.json`, `app.json`, `fixtures/mock-llm.jsonl`, `.gitignore`

**Interfaces:**
- Produces: Build pipeline outputting static SPA into `bundle/` with `"/static/anna-apps/_sdk/latest/index.js"` externalized; `npm test` (Vitest) and `npm run build` scripts; valid Schema 4 `manifest.json`.

- [ ] **Step 1: Initialize git repo and install `@anna-ai/cli` + project dependencies**

Run: `git init && npm i -g @anna-ai/cli` (verify `anna-app --version` and `anna-app doctor`).
Create `.gitignore` excluding `node_modules/`, `bundle/`, `.anna/`, `dist/`, `.DS_Store`.

- [ ] **Step 2: Create `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/styles.css`, and placeholder `src/main.tsx`**

Dependencies: `react`, `react-dom`, `pptxgenjs`, `jszip`, `lucide-react`; devDependencies: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, `tailwindcss`, `@tailwindcss/vite`, `vitest`, `jsdom`, `@testing-library/react`.
`vite.config.ts` MUST set `base: "./"`, `build.outDir: "bundle"`, `build.emptyOutDir: true`, and `build.rollupOptions.external: ["/static/anna-apps/_sdk/latest/index.js"]`.

- [ ] **Step 3: Create `manifest.json`, `app.json`, and `fixtures/mock-llm.jsonl`**

`manifest.json` MUST match the exact Schema 4 JSON from Spec §6 (`share: true`, `browser_permissions: ["fullscreen"]`, `csp_overrides`, `form_factors: ["desktop"]`).
`fixtures/mock-llm.jsonl` MUST include deterministic entries for outline `llm.complete`, streaming deck `llm.stream`, and batch-annotation `llm.complete` so `anna-app dev --llm mock --mock-llm fixtures/mock-llm.jsonl` works immediately at 0 CU.

- [ ] **Step 4: Verify build and `anna-app validate`**

Run: `npm run build && anna-app validate --manifest ./manifest.json --bundle ./bundle`
Expected: Vite outputs `bundle/index.html` cleanly; `anna-app validate` exits 0 with no errors.

- [ ] **Step 5: Commit**

```bash
git add .gitignore package.json tsconfig.json vite.config.ts index.html manifest.json app.json fixtures/ src/
git commit -m "chore: scaffold PrismDeck SPA with Anna Schema 4 manifest and mock fixtures"
```

---

### Task 2: Domain Schema, 6 Curated Themes, Brand Palette Extractor & Bilingual Zero-CU Demo Deck

**Files:**
- Create: `src/domain/schema/deck.ts`
- Create: `src/domain/theme/themes.ts`
- Create: `src/domain/demo/demoDeck.ts`
- Test: `tests/domain/schemaAndTheme.test.ts`

**Interfaces:**
- Produces in `src/domain/schema/deck.ts`:
  - Types: `LayoutType` (`"cover" | "section" | "bullets" | "two-column" | "metrics" | "timeline" | "chart" | "table" | "image-split"`), `DensityMode` (`"big-bold" | "presenting" | "reading"`), `ChartType` (`"bar" | "line" | "doughnut"`), `SlideImageRef` (`{ source: "aps" | "url" | "ai" | "web"; apsPath?: string; r2Key?: string; url?: string; caption?: string; attribution?: string }`), `CitationItem`, `SlideAnnotation`, `ChartSpec`, `TableSpec`, `MetricItem`, `TimelineStep`, `SlideAST`, `DeckMeta`, `Deck`, `OutlineSlide`, `DeckOutline`, `CuLedgerEntry`.
  - Functions: `createEmptySlide(layout: LayoutType, id?: string): SlideAST`, `validateDeck(input: unknown): Deck`, `estimateSpeakingSeconds(slides: SlideAST[]): { perSlide: number[]; total: number }`.
- Produces in `src/domain/theme/themes.ts`:
  - `BUILT_IN_THEMES: ThemeConfig[]` (6 themes from Spec §5.2), `getThemeById(id: string): ThemeConfig`, `contrastRatio(hexA: string, hexB: string): number`, `buildBrandTheme(primaryHex: string, name?: string, accentHex?: string): ThemeConfig`.
- Produces in `src/domain/demo/demoDeck.ts`:
  - `createDemoDeck(locale: "zh-CN" | "en"): Deck` (7-slide showcase covering `cover`, `metrics`, `chart`, `two-column`, `timeline`, `table`, `bullets`, complete with citations and speaker notes).

- [ ] **Step 1: Write failing tests in `tests/domain/schemaAndTheme.test.ts`**

Test:
- `all_6_built_in_themes_meet_wcag_aa_contrast`: every theme's `ink` vs `bg` ≥ 4.5 and `accent` vs `accentInk` ≥ 4.5.
- `buildBrandTheme_ensures_readable_contrast_for_light_and_dark_inputs`: passing `#FFFF00` or `#000000` still yields contrast ≥ 4.5 for body and accent text.
- `createDemoDeck_produces_valid_7_slide_bilingual_decks`: both `"zh-CN"` and `"en"` decks pass `validateDeck`, contain at least 1 `chart`, 1 `metrics`, 1 `table`, citations, and speaker notes.
- `estimateSpeakingSeconds_returns_nonzero_totals`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/domain/schemaAndTheme.test.ts`
Expected: FAIL with module-not-found errors.

- [ ] **Step 3: Implement `deck.ts`, `themes.ts`, and `demoDeck.ts`**

Keep schema strict and compact; `buildBrandTheme` computes relative luminance and picks dark/light ink automatically for guaranteed WCAG AA readability.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/domain/schemaAndTheme.test.ts`
Expected: PASS (4/4).

- [ ] **Step 5: Commit**

```bash
git add src/domain/schema/ src/domain/theme/ src/domain/demo/ tests/domain/schemaAndTheme.test.ts
git commit -m "feat(domain): add SlideAST schema, 6 WCAG themes, brand builder, and bilingual demo deck"
```

---

### Task 3: Single-Source-of-Truth 16:9 Coordinate Layout Engine & Overflow Linter

**Files:**
- Create: `src/domain/layout/engine.ts`
- Create: `src/domain/linter/linter.ts`
- Test: `tests/domain/layoutAndLinter.test.ts`

**Interfaces:**
- Consumes: `SlideAST`, `ThemeConfig`, `DensityMode` from Task 2.
- Produces in `src/domain/layout/engine.ts`:
  - Constants: `SLIDE_W = 13.333`, `SLIDE_H = 7.5` (inches, 16:9).
  - Types: `LayoutBox` (discriminated union: `text` | `shape` | `chart` | `table` | `image`, each with `{ id, kind, x, y, w, h, ... }`, optional `editField` binding for inline canvas editing).
  - Functions: `estimateTextLines(text: string, widthIn: number, fontSizePt: number): number`, `computeSlideLayout(slide: SlideAST, theme: ThemeConfig, density: DensityMode): { boxes: LayoutBox[]; overflowWarnings: string[] }`.
- Produces in `src/domain/linter/linter.ts`:
  - Types: `LintIssue` (`{ slideId, slideIndex, code: "overflow" | "generic_title" | "high_density" | "missing_citation" | "empty_chart"; severity: "error" | "warn"; messageKey: string; autoFixable: boolean }`).
  - Functions: `lintDeck(deck: Deck, theme: ThemeConfig): LintIssue[]`, `autoFixSlide(slide: SlideAST, density: DensityMode): SlideAST`.

- [ ] **Step 1: Write failing tests in `tests/domain/layoutAndLinter.test.ts`**

Test:
- `every_layout_type_stays_within_16_9_bounds`: for all 9 `LayoutType`s, every `LayoutBox` satisfies `x >= 0`, `y >= 0`, `x + w <= SLIDE_W + 0.01`, `y + h <= SLIDE_H + 0.01`, and `w > 0 && h > 0`.
- `cjk_and_latin_long_text_triggers_autofit_and_overflow_warning` *(Review Focus #2)*: a `bullets` slide with 10 very long CJK+English bullets steps font size down to floor (`≥ 11pt`) and reports an `"overflow"` warning rather than producing negative/out-of-bounds boxes.
- `density_modes_adjust_typography_scale`: `big-bold` title/body pt > `presenting` > `reading`.
- `linter_flags_generic_titles_and_unverified_numbers`: flags `"背景"` / `"Overview"` as `generic_title` and flags numeric claims when `deck.sources.length > 0` and `slide.citationIds.length === 0`.
- `autoFixSlide_trims_overflow_bullets_cleanly`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/domain/layoutAndLinter.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/domain/layout/engine.ts` and `src/domain/linter/linter.ts`**

Use exact CJK (`1.0em`) vs Latin (`0.55em`) character width estimation (`pt / 72` inches per em) in `estimateTextLines`, step down font size in 1–2pt increments down to floor (20pt title / 11pt body), and emit deterministic `LayoutBox[]` for all 9 layouts (including footer slide number + citation badge strip).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/domain/layoutAndLinter.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/layout/ src/domain/linter/ tests/domain/layoutAndLinter.test.ts
git commit -m "feat(domain): implement single-source 16:9 layout engine and slide linter"
```

---

### Task 4: AI Prompt Builders, Streaming NDJSON Parser & Batch Diff Engine

**Files:**
- Create: `src/domain/prompts/prompts.ts`
- Create: `src/domain/diff/diff.ts`
- Test: `tests/domain/promptsAndDiff.test.ts`

**Interfaces:**
- Consumes: `Deck`, `DeckOutline`, `SlideAST`, `SlideAnnotation`, `CitationItem` from Task 2.
- Produces in `src/domain/prompts/prompts.ts`:
  - `buildOutlinePrompt(input: OutlinePromptInput): { systemPrompt: string; userPrompt: string }`
  - `parseOutlineResponse(rawText: string): DeckOutline`
  - `buildDeckStreamPrompt(outline: DeckOutline, sources: CitationItem[], opts: DeckGenOptions): { systemPrompt: string; userPrompt: string }`
  - `createSlideStreamParser(): { push(chunk: string): SlideAST[]; finish(): { slides: SlideAST[]; incompleteTail: string } }` (parses NDJSON / line-delimited JSON slide objects as tokens stream in, stripping markdown fences)
  - `buildContinuePrompt(outline: DeckOutline, completedIndices: number[], sources: CitationItem[]): { systemPrompt: string; userPrompt: string }`
  - `buildBatchRevisionPrompt(deck: Deck, annotations: SlideAnnotation[]): { systemPrompt: string; userPrompt: string }`
  - `parseBatchRevisionResponse(rawText: string, originalSlides: SlideAST[]): SlideAST[]`
- Produces in `src/domain/diff/diff.ts`:
  - Types: `FieldDiff` (`{ field: string; before: string; after: string }`), `SlideDiff` (`{ slideId: string; slideIndex: number; before: SlideAST; after: SlideAST; changes: FieldDiff[] }`).
  - Functions: `computeSlideDiffs(originalSlides: SlideAST[], revisedSlides: SlideAST[]): SlideDiff[]`, `applyAcceptedDiffs(originalSlides: SlideAST[], diffs: SlideDiff[], acceptedIds: Set<string>): SlideAST[]`.

- [ ] **Step 1: Write failing tests in `tests/domain/promptsAndDiff.test.ts`**

Test:
- `parseOutlineResponse_strips_markdown_fences_and_validates_layouts`.
- `stream_parser_salvages_complete_slides_on_truncated_json` *(Review Focus #1)*: feed 3 complete JSON slide lines wrapped in ```` ```ndjson ```` plus a 4th truncated half-line; verify `push`/`finish` returns the 3 valid `SlideAST`s without throwing and reports non-empty `incompleteTail`.
- `buildBatchRevisionPrompt_includes_only_annotated_slides_and_notes`: ensures unannotated slides are omitted to save CU.
- `computeSlideDiffs_and_applyAcceptedDiffs_applies_selective_acceptance`: accepting Slide 2 while rejecting Slide 5 mutates only Slide 2 and preserves Slide 5 verbatim.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/domain/promptsAndDiff.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `prompts.ts` and `diff.ts`**

Prompts enforce claim-based action titles, varied layout mix, compact JSON schema, citation IDs `[S#]`/`[W#]`, and NDJSON one-slide-per-line streaming format.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/domain/promptsAndDiff.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/domain/prompts/ src/domain/diff/ tests/domain/promptsAndDiff.test.ts
git commit -m "feat(domain): add AI prompts, resilient NDJSON stream parser, and batch diff engine"
```

---

### Task 5: Client-Side Multi-Format Source Parser & `.pptx` Theme Color Extractor

**Files:**
- Create: `src/ports/fileParserPort.ts`
- Create: `src/adapters/fileParsers.ts`
- Test: `tests/adapters/fileParsers.test.ts`

**Interfaces:**
- Consumes: `CitationItem`, `ThemeConfig`, `buildBrandTheme` from Task 2.
- Produces in `src/ports/fileParserPort.ts`:
  - `ParseResult`: `{ fileName: string; format: string; citations: CitationItem[]; extractedTheme?: ThemeConfig; warning?: string; truncated: boolean }`.
  - `parseUploadedFile(file: { name: string; bytes: Uint8Array }): Promise<ParseResult>`, `parseRawTextToCitations(text: string, label?: string): CitationItem[]`, `extractDominantHexFromImage(blob: Blob): Promise<string>` (Canvas sampling for Logo brand-color extraction).

- [ ] **Step 1: Write failing tests in `tests/adapters/fileParsers.test.ts`**

Test:
- `parses_markdown_and_csv_into_numbered_S_citations`: caps total text cleanly (≤ 12,000 chars) and produces `[S1]`, `[S2]` snippets.
- `parses_docx_and_pptx_zip_xml_and_extracts_pptx_theme_colors`: builds synthetic minimal `.docx` (`word/document.xml`) and `.pptx` (`ppt/slides/slide1.xml` + `ppt/theme/theme1.xml` with `a:clrScheme`) using `jszip` in test; asserts text extraction AND `extractedTheme` matches the `accent1`/`dk1` hex colors.
- `handles_corrupt_or_encrypted_pdf_gracefully` *(Review Focus #4)*: passes invalid/empty PDF bytes; asserts `parseUploadedFile` resolves (never throws) with `citations: []` and a clear `warning` string.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/adapters/fileParsers.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `src/ports/fileParserPort.ts` and `src/adapters/fileParsers.ts`**

Use `jszip` for `.docx` and `.pptx` XML extraction (pure JS, zero external network). For `.pdf`, implement lightweight main-thread PDF text stream extraction (no external Web Worker URL, 100% CSP-safe) with graceful fallback warning on scanned/encrypted PDFs.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/adapters/fileParsers.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ports/fileParserPort.ts src/adapters/fileParsers.ts tests/adapters/fileParsers.test.ts
git commit -m "feat(adapters): add client-side md/csv/docx/pptx/pdf parser and pptx theme extractor"
```

---

### Task 6: 1:1 Editable `.pptx` Exporter & Self-Contained `share.publish` HTML Builder

**Files:**
- Create: `src/domain/export/shareHtml.ts`
- Create: `src/adapters/pptxExporter.ts`
- Create: `src/adapters/sharePublisher.ts`
- Test: `tests/adapters/exportAndShare.test.ts`

**Interfaces:**
- Consumes: `Deck`, `ThemeConfig`, `computeSlideLayout` (Tasks 2–3), `HostPort` (defined cleanly in Task 7 or shared types imported from `src/ports/hostPort.ts` — define `src/ports/hostPort.ts` here or pass narrow upload/share/download callbacks so Task 6 stays decoupled).
- Produces in `src/domain/export/shareHtml.ts`:
  - `buildShareHtml(deck: Deck, theme: ThemeConfig, resolvedImages: Record<string, string>): string` (returns a complete self-contained HTML5 document with inline CSS/JS, keyboard nav `←`/`→`/`Space`, speaker-notes drawer, desktop 16:9 & responsive mobile stacked view, and zero external `<script>`/`<link>`/`fetch` calls).
- Produces in `src/adapters/pptxExporter.ts`:
  - `exportDeckToPptxBytes(deck: Deck, theme: ThemeConfig, imageResolver: ImageByteResolver): Promise<{ bytes: Uint8Array; filename: string; corsBlockedSlides: Array<{ slideIndex: number; url: string }> }>`
  - `saveAndDownloadPptx(host: HostPort, deck: Deck, theme: ThemeConfig, imageResolver: ImageByteResolver): Promise<{ path: string; corsBlockedSlides: Array<{ slideIndex: number; url: string }> }>`
- Produces in `src/adapters/sharePublisher.ts`:
  - `publishDeckShare(host: HostPort, deck: Deck, theme: ThemeConfig, opts?: { pubId?: string; imageResolver?: ImageByteResolver }): Promise<{ pubId: string; url: string; version: number; corsBlockedSlides: Array<{ slideIndex: number; url: string }> }>`

- [ ] **Step 1: Write failing tests in `tests/adapters/exportAndShare.test.ts`**

Test:
- `pptx_exporter_produces_valid_pptx_zip_with_native_chart_and_speaker_notes`: exports `createDemoDeck("en")`, opens resulting `Uint8Array` with `jszip`, verifies `ppt/slides/slide1.xml..slide7.xml` exist, `ppt/charts/chart1.xml` exists (native PowerPoint Chart!), and `ppt/notesSlides/notesSlide1.xml` contains speaker notes + citations.
- `share_html_is_self_contained_with_zero_external_network_refs`: asserts output HTML has no `https://` script/stylesheet links, no `fetch(` calls, contains every slide title and SVG chart markup, and renders keyboard navigation controls.
- `cors_blocked_external_image_url_returns_structured_warning_without_throwing` *(Review Focus #3)*: passes a slide with external `url: "https://blocked.example/img.png"` and a resolver that throws a CORS `TypeError`; verifies both `exportDeckToPptxBytes` and `publishDeckShare` succeed cleanly and return `corsBlockedSlides: [{ slideIndex, url }]`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/adapters/exportAndShare.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `shareHtml.ts`, `pptxExporter.ts`, and `sharePublisher.ts` (along with `src/ports/hostPort.ts` interface)**

In `pptxExporter.ts`, iterate `computeSlideLayout(slide, theme, deck.density).boxes` directly into `pptxgenjs` primitives (`addText`, `addShape`, `addTable`, `addChart`, `addImage`, `addNotes`) so positions match the canvas 1:1. In `sharePublisher.ts`, render Slide 1 cover thumbnail (`shares/<deckId>/og.png` when Canvas is available), upload `shares/<deckId>/index.html` (+ any APS slide images referenced directly from `files.*`), and call `host.sharePublish({ paths, entry, title, description, thumbnail_path, pub_id })`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/adapters/exportAndShare.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ports/hostPort.ts src/domain/export/ src/adapters/pptxExporter.ts src/adapters/sharePublisher.ts tests/adapters/exportAndShare.test.ts
git commit -m "feat(export): add 1:1 native-chart PPTX exporter and connect-src-none share HTML publisher"
```

---

### Task 7: Anna Host API Adapter, Unified APS Asset Persistence & Standalone Fallback

**Files:**
- Create: `src/adapters/annaHostAdapter.ts`
- Create: `src/adapters/standaloneAdapter.ts`
- Test: `tests/adapters/hostAdapter.test.ts`

**Interfaces:**
- Implements: `HostPort` from `src/ports/hostPort.ts`.
- Produces in `src/adapters/annaHostAdapter.ts`:
  - `connectHost(): Promise<HostPort>` (dynamically imports `"/static/anna-apps/_sdk/latest/index.js"`, calls `AnnaAppRuntime.connect()`, wires `llm.complete`, `llm.stream` with fallback to `complete`, `llm.catalog`, `web.search`, `web.imageSearch`, `web.imageFetch`, `image.generate` with immediate copy-to-APS `files.*` persistence + `image.resign` fallback, `storage.*`, `files.*`, `files.download`, `share.*`, `window.set_title`, `onThemeChange`, `onLocaleChange`, and `on("entry_payload")`; falls back cleanly to `createStandaloneHost()` when outside an Anna iframe).

- [ ] **Step 1: Write failing tests in `tests/adapters/hostAdapter.test.ts`**

Test:
- `llm_complete_always_passes_thinking_false_and_records_cu_usage`.
- `image_generate_copies_result_to_aps_files_for_durability_and_falls_back_to_r2Key`: mocks `image.generate` returning `{ url, r2_key }`, verifies `files.upload_init` → PUT → `files.upload_finalize` stores durable `apsPath`, and when upload fails it falls back gracefully to `r2Key`.
- `files_upload_and_download_follows_two_phase_protocol`: verifies `upload_init` → PUT with exact `Content-Type` → `upload_finalize` → `files.download`.
- `quota_exceeded_error_surfaces_requiredCu_and_remainingCu_without_retrying`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/adapters/hostAdapter.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement `annaHostAdapter.ts` and `standaloneAdapter.ts`**

Ensure `annaHostAdapter.ts` never swallows error codes (`APP_QUOTA_EXCEEDED`, `llm_disabled`, `share_not_declared`, `rate_limited`), supports `llm.stream` token accumulation even when `_meta.textOmitted` is true, and respects `anna.theme` / `anna.locale` subscriptions.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/adapters/hostAdapter.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/adapters/annaHostAdapter.ts src/adapters/standaloneAdapter.ts tests/adapters/hostAdapter.test.ts
git commit -m "feat(adapters): wire Anna Host API adapter with APS image durability and standalone fallback"
```

---

### Task 8: Studio UI Core — State Store, i18n, Creation Hub, Outline Editor & 16:9 Canvas

**Files:**
- Create: `src/ui/i18n/strings.ts`
- Create: `src/ui/state/useDeckStore.ts`
- Create: `src/ui/components/ChartSvg.tsx`
- Create: `src/ui/components/SlideCanvas.tsx`
- Create: `src/ui/components/CreationHub.tsx`
- Create: `src/ui/components/OutlineEditor.tsx`
- Create: `src/ui/App.tsx` (root shell: theme/locale sync, CreationHub/Outline/Canvas routing, non-destructive `entry_payload` banner)
- Test: `tests/ui/appHandoff.test.tsx`

**Interfaces:**
- Consumes: Domain modules (Tasks 2–4), `fileParsers` (Task 5), `HostPort` (Task 7).
- Produces: Complete Creation → Outline → 16:9 Interactive Canvas flow, debounced `anna.storage.*` deck persistence, undo/redo history, CU ledger state, and non-destructive `entry_payload` handling.

- [ ] **Step 1: Write failing UI test in `tests/ui/appHandoff.test.tsx`**

Test:
- `demo_button_loads_7_slide_deck_with_zero_llm_calls`.
- `entry_payload_on_active_deck_shows_non_destructive_banner_and_never_auto_spends_cu` *(Review Focus #5)*: mount app with an active deck open, emit `entry_payload` `{ topic: "2026 AI Agents" }`, verify active deck slides remain untouched, zero `llmComplete`/`llmStream` calls fired, and a dismissible banner appears with "Start New" / "Dismiss".

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run tests/ui/appHandoff.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement `strings.ts`, `useDeckStore.ts`, `ChartSvg.tsx`, `SlideCanvas.tsx`, `CreationHub.tsx`, `OutlineEditor.tsx`, and initial `App.tsx`**

Craft a clean, high-contrast Linear/Keynote-grade studio visual hierarchy with `[data-theme="light"|"dark"]` tokens, exact 16:9 scaled `SlideCanvas` rendering directly from `computeSlideLayout()`, clickable inline editing, clickable `[S#]`/`[W#]` citation popovers, and smooth streaming slide arrival.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx vitest run tests/ui/appHandoff.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/ui/i18n/ src/ui/state/ src/ui/components/ChartSvg.tsx src/ui/components/SlideCanvas.tsx src/ui/components/CreationHub.tsx src/ui/components/OutlineEditor.tsx src/ui/App.tsx tests/ui/appHandoff.test.tsx
git commit -m "feat(ui): add creation hub, outline editor, 16:9 SlideCanvas, and native SVG charts"
```

---

### Task 9: Studio Workbench Full Loop, Modals, Presenter Mode & Anna Bundle Validation

**Files:**
- Create: `src/ui/components/StudioWorkbench.tsx`
- Create: `src/ui/components/BatchDiffModal.tsx`
- Create: `src/ui/components/ImagePickerModal.tsx`
- Create: `src/ui/components/PresenterView.tsx`
- Create: `src/ui/components/ShareModal.tsx`
- Modify: `src/ui/App.tsx` (wire full `StudioWorkbench`, `PresenterView`, and all modals)
- Modify: `src/main.tsx`
- Create: `tests/integration/bundle.smoke.test.ts`

**Interfaces:**
- Consumes: All domain, adapter, and UI core components from Tasks 2–8.
- Produces: Production static SPA in `bundle/` passing `vitest`, `anna-app validate --strict`, and `mountBundle` smoke test.

- [ ] **Step 1: Implement `StudioWorkbench.tsx`, `BatchDiffModal.tsx`, `ImagePickerModal.tsx`, `PresenterView.tsx`, `ShareModal.tsx`, and `App.tsx`**

Wire:
- 3-pane workbench (thumbnail rail + 16:9 canvas & speaker notes/timer drawer + 3-tab inspector: Layout/Chart/Image, AI Refine & Batch Annotations, Design/Brand Extractor/Linter).
- Top bar CU Ledger pill (showing session CU spent + remaining CU from `llm.catalog`).
- `ImagePickerModal`: Local Upload (0 CU) | External URL (0 CU) | Web Image Search (`web.image_search` + `web.image_fetch`) | AI Image Gen (reads `llm.catalog({ serviceType: "image_gen" })`, displays exact CU per model, defaults to lowest-CU model).
- `BatchDiffModal`: side-by-side before/after diff with per-slide Accept/Reject checkboxes.
- `PresenterView`: `requestFullscreen()` with graceful in-window theater fallback, `←`/`→`/`Space`/`Esc` shortcuts, live elapsed timer, speaker notes toggle.
- `ShareModal`: publish / republish (`pub_id`) / copy link / revoke + CORS blocked-image resolution prompt.

- [ ] **Step 2: Write integration smoke test in `tests/integration/bundle.smoke.test.ts`**

Verify built `bundle/index.html` exists, `manifest.json` validates against Schema 4 constraints, and all unit + UI tests pass (`npx vitest run`).

- [ ] **Step 3: Build production bundle and run strict Anna CLI validation**

Run: `npm run build && npx vitest run && anna-app validate --strict --manifest ./manifest.json --bundle ./bundle`
Expected: 100% unit/UI tests PASS, `bundle/` ≤ 5 MB and < 50 files, `anna-app validate --strict` passes with 0 errors.

- [ ] **Step 4: Run local zero-CU harness visual verification**

Run: `anna-app dev --llm mock --mock-llm fixtures/mock-llm.jsonl`
Verify in browser at `http://localhost:5180/`: demo deck loads (0 CU), inline editing works, chart values update live, theme & density switch live, mock outline + stream + batch diff run cleanly, `.pptx` export downloads validly, presenter mode opens cleanly.

- [ ] **Step 5: Commit**

```bash
git add src/ui/ src/main.tsx tests/integration/
git commit -m "feat(ui): complete PrismDeck studio workbench, batch diff, presenter, and share flows"
```

---

### Task 10: Phases 2–4 — Staging Real-LLM Calibration (< 60 CU), Store Polish & Submission

*(Requires user to have completed `staging.anna.partners` registration, email verification, Verified Developer activation, and `anna-app login --host https://staging.anna.partners`.)*

**Files:**
- Create: `README.md` (bilingual architecture, features, CU report, local dev guide)
- Create: `assets/logo.svg` (crisp PrismDeck app icon) and `assets/screenshots/01..06.png`

- [ ] **Step 1: Authenticate CLI & Set Developer Handle on Staging**

Run: `anna-app login --host https://staging.anna.partners && anna-app account set-handle <your-handle> && anna-app whoami`
Expected: Logged-in user + `@handle` displayed.

- [ ] **Step 2: Focused Real-LLM Calibration (Budget ≤ 25 CU)**

Run: `anna-app dev --llm real` (or `anna-app dev --storage aps` to verify real APS `files.*` & `share.*` locally)
Execute 2 focused end-to-end checks: (a) 1-sentence prompt + optional web search → outline → stream deck; (b) cross-slide batch annotation diff. Record exact CU consumed; fix any prompt/schema formatting edge cases.

- [ ] **Step 3: Push Working Draft & Verify Live on Staging (Budget ≤ 30 CU)**

Run: `anna-app apps push && anna-app apps sync-meta`
Install `0.0.0-draft` in browser at `https://staging.anna.partners`, verify:
1. Full 1-deck generation + persistence across reload (`anna.storage.*`).
2. 1 economical visual call (`web.image_fetch` or lowest-CU `image.generate`) persisted to APS `files.*` (verifying real staging CSP headers for R2 images!).
3. Export `.pptx` via `anna.files.download` and verify editable text + native chart + notes in Keynote/PowerPoint/WPS.
4. Publish public share link via `anna.share.publish` and open it in an incognito browser tab (desktop & mobile viewport).

- [ ] **Step 4: Capture 6 Store Screenshots, Upload Logo, Write `README.md` & Push GitHub Repo (0 CU)**

Update `app.json` / Console Listing tab (logo, tagline, description, 6 screenshots, GitHub homepage URL) and run `anna-app apps sync-meta`. Commit and push clean GitHub repository.

- [ ] **Step 5: Final Validation, Publish Immutable Version, Submit Review & Release**

Run: `npm run build && anna-app validate --strict && anna-app apps publish && anna-app apps submit-review && anna-app apps status prismdeck`
Expected: `status` transitions to `PENDING_REVIEW` with newest cut version pinned as review candidate; once admin approves (`APPROVED`), run `anna-app apps release <version>` so status becomes `PUBLISHED`. Record total CU consumed across all testing (< 60 CU / 1,000 CU).
