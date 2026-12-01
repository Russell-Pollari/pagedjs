# Part3 paginator

A fork of Paged.js 0.4.3 shaped for one job: take HTML and styles, lay them out
into pages, and return a preview and a page map. The browser preview and the
server PDF run the same engine bundle with the same request, so they break
pages in the same places.

## Use

```js
import { paginate } from "pagedjs/paginate";

const result = await paginate({
  html,                         // the document body
  css,                          // document CSS (may contain @page rules)
  page: {                       // or describe the page as data
    size: "letter",
    margins: { top: "2cm", right: "1.5cm", bottom: "1.5cm", left: "1.5cm" },
    footer: { html: footerHtml, box: "bottom-left" },
    header: { html: headerHtml, box: "top-right", skipFirst: true },
    pageNumbers: { box: "bottom-right", format: "Page {page} of {pages}" },
  },
  fonts: [{ family: "Inter", weight: 400, url: "/fonts/Inter-Regular.woff2" }],
  hostCss,                      // unparsed CSS for the frame: page gaps, shadows
  container,                    // optional: show the pages here when ready
  signal,                       // optional: AbortSignal
});

result.pageCount; result.pageMap; result.warnings;
result.html; result.css;        // the paged markup and its CSS
result.frame; result.destroy();
```

The layout runs in an iframe the library creates. The calling page's CSS, zoom
transforms, position and scroll cannot change it, and nothing it produces
reaches the calling page.

On a server, load `dist/part3-engine.js` into the page Chromium will print and
call `window.Part3Engine.run(request)` with the same `html`, `css`, `page` and
`fonts`.

`warnings` are structured (`code`, `message`, `page`, `id`):
`content-clipped`, `unable-to-layout`, `layout-repeated`, `page-overflow`,
`font-failed`, `stylesheet-failed`.

Break hints can be written in the markup, with no CSS to parse:
`data-break-before="page"`, `data-break-after="page"`, and an inline
`break-inside: avoid`.

## What changed from Paged.js 0.4.3

- Layout no longer depends on where the pages sit, how they are zoomed, or
  how far the host page is scrolled.
- Elements with no layout box are skipped when looking for the overflow.
- Text is no longer lost when a page is cut inside a padded block
  (see `BASELINE_CHANGES.md`).
- Cancellation, structured warnings, and a page map on every result.
- An immediate scheduler: no animation frame per page (about 3x faster, and
  no stall in a background tab).
- The engine bundle is 181 KB minified, down from 498 KB: it uses a css-tree
  entry without the property-grammar data or source maps, and only the Paged
  Media handlers Part3 uses (`src/part3/handlers.js` lists what is left out).

`dist/paged.js` and `dist/paged.polyfill.js` are still built, with every
handler and the same fixes.

## Build and test

```sh
npm run part3:build
npm run part3:test    # matrix, checks, parity, api-checks
node part3/harness/bundle-size.mjs
SPECS_CHROMIUM=<path to chrome> npx jest --config=specs/jest.config.js   # upstream specs, Node 18
```

Against a running pdf-render (does the PDF break where the preview does?):

```sh
PDF_RENDER_URL=http://localhost:8099 PDF_RENDER_TOKEN=... node part3/harness/pdf-trial.mjs --engine part3
```

Fixtures in `part3/fixtures/local/` and their baselines are ignored by git:
put real documents there.

## Not done yet

- `page` is turned into `@page` CSS and parsed by the stock at-page handler
  (2,200 lines, the largest part of what remains). Generating the page boxes
  directly from the config would remove it and most of the remaining CSS
  parsing.
- Fixtures use system fonts. A real parity gate needs the production font
  files loaded through `fonts`.
