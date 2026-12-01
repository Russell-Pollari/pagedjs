# Where this fork paginates differently from Paged.js 0.4.3

`part3/baselines/stock-0.4.3/` holds the page maps unmodified 0.4.3 produces
with the page at the viewport origin (what Part3's pdf-render does today).
`part3/baselines/expected/` holds what this fork must produce. Every
difference between the two is listed here with its reason.

## 1. Text is no longer lost at a page break inside a padded block

Fixtures changed: `cover-nested`, `cover-hidden-blocks`, and the local real
cover page. `report-long` is unchanged.

Stock 0.4.3 loses text. When it cuts a page in the middle of a paragraph, the
part left behind gets its trailing `padding-bottom` back (Part3 sections set it
inline, which beats Paged.js's own `[data-split-to]` rule, and that rule is
applied too late anyway). If the padded remainder no longer fits, the browser
moves the whole table row past the page edge. Stock never looks again: the row
is clipped on that page and the next page continues after it. On
`cover-nested` the label and first two lines of a section vanish from the
output; on a real customer cover page three paragraphs do.

The fork re-checks for overflow after every cut (`Layout.settleBreakToken`) and
moves the break earlier until the page holds only what fits. The affected
section now starts the next page whole, so later breaks shift.

The harness reports this independently of the engine (`lost text pN`), and
stock fails that check on all three fixtures.

## 2. Sub-pixel rounding at a page edge

Stock rounds absolute viewport coordinates, so whether a line that ends within
a pixel of the page edge fits depends on where the page sits on screen. The
fork measures relative to the page area, which gives the same answer
everywhere. No Part3 fixture changes because of this. One upstream spec does
(`specs/notes/footnotes-lastpage`: 5 pages where stock gives 6 when pages are
laid out side by side).

## Upstream spec suite

`SPECS_CHROMIUM=<chrome> npx jest --config=specs/jest.config.js` on Node 18:
stock 0.4.3 fails 17 of 367 on current Chromium (string-set and footnotes
suites); the fork fails the same 17 plus the footnotes case above.
