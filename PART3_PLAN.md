# Part3 paginator: plan for this fork

## Status (2026-12-01)

Built on branch `part3`, cut from `v0.4.3`. Local commits only; nothing pushed.

| Phase | State |
|---|---|
| 0. Fixtures and page-map harness | Done |
| 1. Thin fork | Done. Also fixed a text-loss bug in stock 0.4.3 found on the way (`part3/BASELINE_CHANGES.md`) |
| 2. `paginate()` and the isolated host | Done |
| 3. Hollow out | Partly. Engine is 181 KB, down from 498 KB. `@page` is still parsed by the stock at-page handler |
| 4. Try it in Part3 | pdf-render: done, on a local branch of the services repo. App: not wired yet |

How to use it and what is left: `part3/README.md`.

Goal: one pagination engine for Part3's browser previews and server PDFs, so a
preview and its PDF break pages in the same place. Built from Paged.js, shaped
for our use case: HTML and styles in, a preview and a page map out.

## Decision needed first: which Paged.js to build on

The fork's `main` is the unreleased 0.5 rewrite. Part3 production runs 0.4.3.
I ran both on the same fixtures in headless Chromium.

| | v0.4.3 (production today) | `main` (0.5.0-beta.2) |
|---|---|---|
| Real multi-type cover page, measurer at the origin | 2 pages, correct | 2 pages, same break |
| Measurer 100,000px off-screen (P3-9419) | fails | correct |
| Inside `scale(0.6)` (zoom bug) | fails (1 page) | correct |
| HTML passed as a string (how Part3 calls it) | works | crashes (`disableRules`) |
| 40-section document | 4 pages | 4 pages, page 3 breaks one section earlier |
| 400-section document | 34 pages, 0.74s | 35 pages, 1.40s |
| Size of `src` | about 9,500 lines | about 13,400 lines |
| Track record | 6 months of prod logs, zero layout warnings | unreleased; open reports of dropped table rows (#351) |

**Recommendation: build on v0.4.3.** `main` already fixes our two hosting bugs,
but it breaks pages differently from what customers get today, is about twice
as slow on long documents, and is a larger, less proven codebase to hollow out.
Starting from 0.4.3 keeps every report PDF paginating exactly as it does now
while we fix the bugs ourselves (both fixes are small and already proven). We
can port individual ideas from `main` where they help.

The case for `main`: its layout rewrite is more robust to hosting, and upstream
effort goes there. If you'd rather accept changed page breaks in reports now,
say so and phase 1 shrinks.

Branch: `part3`, cut from tag `v0.4.3`. Upstream stays reachable as the
`upstream` remote.

## Phase 0: fixtures and a page-map harness

Everything after this is judged against it.

- `part3/fixtures/`: a real multi-type cover page (local only, never committed), the default cover templates,
  a long report using `reportpreview.css` (cover, table of contents, items with
  photos and tables, running header and footer, page numbers), and long
  synthetic documents.
- `part3/harness/`: runs a fixture in headless Chromium and writes a **page
  map**: for each page, the first and last block id and the text offset of the
  break.
- **Baseline:** page maps from stock 0.4.3 with the page at the origin, which is
  what pdf-render produces today.
- **Rule for every later phase:** baseline maps do not change unless we decide
  they should, and the reason is written down.

## Phase 1: thin fork (fix what bites)

1. **Position-independent layout.** `findOverflow`, `hasOverflow` and
   `textBreak` measure relative to the page area, not the viewport, and correct
   for any scale transform. Fixes P3-9419 and the zoom bug at the source.
2. **Skip nodes with no layout box** (`display: none` set by CSS Paged.js never
   parsed, `<style>` elements).
3. **Cancellation.** `preview()` takes an `AbortSignal`; the chunker checks it
   between pages. Removes the builder's wait-for-the-old-layout queue.
4. **Honest completion and errors.** The promise resolves only when fonts and
   images are loaded and every page is laid out. "Unable to layout item"
   becomes a structured warning on the result, not just a console line.
5. **Page map on the result**, in the harness's format.

Gate: the fixture maps are identical across measurer offset (0, -5000,
-100000), scale (0.5 to 1.5) and scroll position, and equal the baseline.

## Phase 2: a `paginate()` API and our own host

```js
const result = await paginate({
  html, css,
  page: { size: 'letter', margins, background, footer, header, pageNumbers },
  fonts: [{ family, weight, style, url }],
  signal,
});
// result: { pageCount, pageMap, warnings, html, mount(container), destroy() }
```

- **Isolated host.** The library creates its own iframe at 100% scale. App CSS
  cannot reach the pages and page CSS cannot leak into the app. This removes
  `scopeCssToSelector` and the "Paged.js leaves its page CSS in `<head>`"
  cleanup in the builder.
- **Explicit fonts.** Loaded with `FontFace` and awaited before layout, so the
  caller states exactly which font files are used.
- **`mount()`** copies the finished pages into the caller's container for
  display; zoom is the caller's concern and no longer touches layout.
- **Server entry.** The same bundle as a plain script. pdf-render loads it,
  calls `paginate()` with the same arguments, and prints.

Gate: the browser host and a pdf-render-style run produce identical page maps
on every fixture.

## Phase 3: hollow it out

Part3 uses a small part of CSS Paged Media: `@page` size and margins, `:first`,
three margin boxes, running header and footer, `counter(page)` and
`counter(pages)`, `break-before/after: page`, and `break-inside: avoid`.

- **Structured page config replaces `@page` parsing** on our path. Page boxes
  and margin boxes are generated from `page: {…}` directly.
- **Remove unused modules**, one at a time, with the fixtures run after each:
  footnotes, string-set, target-counter, target-text, `nth-of-type` and
  following-selector rewriting, position-fixed, bleed and marks.
- **Break hints from markup.** `data-keep` on blocks we never split, in place of
  relying on parsed `break-inside`.
- Keep the chunker, break tokens, text splitting and table rebuilding.

Gate: maps unchanged; bundle size reported before and after (0.4.3 is about
500 KB minified).

## Phase 4: try it in Part3, locally

- Build the package and link it into the app and pdf-render (local path, no
  publish).
- App branch: `PagedCoverPagePreview` and `useReportPreview` call `paginate()`.
- pdf-render local run with the same bundle.
- Parity run: client map vs server map for each fixture, and old vs new PDFs.

## Out of scope here

- **Inter weights.** Previews use Regular/Bold; PDFs use Light/SemiBold. Likely
  the main cause of report differences today. It is a product decision about
  which weight wins, and this engine will make whichever is chosen consistent.
- **Document cover PDFs** stay on WeasyPrint until this is proven on reports.
- **Safari and Firefox exactness.** Layout still uses the browser's text engine;
  Chromium users get exact matches, others near matches.
