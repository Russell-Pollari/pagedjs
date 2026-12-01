// Generates the synthetic fixtures. Each fixture is a directory with:
//   content.html  the document body handed to the paginator
//   paged.css     CSS the paginator parses (@page rules, document styles)
//   host.css      optional CSS that lives in the host page and that the
//                 paginator never parses (how an app's own styles arrive)
// Run: node part3/fixtures/generate.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const write = (name, files) => {
	const dir = path.join(here, name);
	fs.mkdirSync(dir, { recursive: true });
	for (const [file, text] of Object.entries(files)) {
		fs.writeFileSync(path.join(dir, file), text.trim() + "\n");
	}
};

const LOREM = "Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.";
const para = (label) => `<p>${label}. ${LOREM}</p>`;
const LOGO = "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%2260%22><rect width=%22200%22 height=%2260%22 fill=%22%23ccd%22/></svg>";

const BASE = `
html, body, div, p, table, tbody, tr, td, th, h1, h2, h3, ul, li { margin: 0; padding: 0; border: 0; }
body { font-family: Helvetica, Arial, sans-serif; font-size: 14px; line-height: 1.25; color: #111; }
table { border-collapse: collapse; border-spacing: 0; }
td { vertical-align: top; }
`;

// A cover page in the shape Part3's compiler emits: one table cell holds the
// column, and every section is its own table of content-block cells.
const coverSection = (i, extra = "") => `
<div name="section" id="s${i}" style="padding-bottom: 8px"><table style="width: 100%"><tbody><tr>
<td style="width: 30%; font-size: 12px"><div name="content-block" id="s${i}-a"><b>Label ${i}</b></div></td>
<td style="width: 70%; font-size: 12px"><div name="content-block" id="s${i}-b">${para(`Section ${i}`)}${i % 5 === 0 ? para(`Section ${i} more`) + para(`Section ${i} more still`) : ""}${extra}</div></td>
</tr></tbody></table></div>`;
const cover = (sections) => `
<div style="position: relative"><table style="width: 100%"><tbody><tr>
<td id="col1" style="width: 100%; vertical-align: top"><div>${sections}</div></td>
</tr></tbody></table></div>`;
const COVER_PAGE = `
@page { size: letter portrait; margin: 1.5cm 2cm 90px 2cm;
	@bottom-center { content: element(footer); width: 100%; vertical-align: top; } }
.cover-running-footer { position: running(footer); width: 100%; font-size: 10px; }
`;
const FOOTER = `<div class="cover-running-footer"><footer><p>Example Architects</p><p>1 Example Street</p></footer></div>`;

write("cover-nested", {
	"content.html": FOOTER + cover(Array.from({ length: 40 }, (_, i) => coverSection(i + 1)).join("")),
	"paged.css": BASE + COVER_PAGE,
});

// The P3-9419 shape: blocks hidden by host CSS the paginator never sees, and a
// <style> element in the body. Neither has a layout box.
write("cover-hidden-blocks", {
	"content.html": FOOTER + `<style>.review-notes p { margin-bottom: 4px; }</style>` + cover(
		Array.from({ length: 30 }, (_, i) => {
			const n = i + 1;
			const logo = n === 1 ? `<img src="${LOGO}" style="height: 60px" alt="">` : "";
			const hidden = n % 4 === 0 ? `<div class="edit-only" id="s${n}-hidden">END OF FORM ${n}</div>` : "";
			return coverSection(n, logo) + hidden;
		}).join("")
	),
	"paged.css": BASE + COVER_PAGE,
	"host.css": `.edit-only { display: none; }`,
});

// A report in the shape of Part3's: cover, contents, sections of items with
// photos and tables, a running header and footer, and page numbers.
const item = (s, i) => `
<div class="item" id="s${s}-i${i}">
<h3>${s}.${i} Observation</h3>
${para(`Item ${s}.${i}`)}${i % 3 === 0 ? para(`Item ${s}.${i} detail`) : ""}
${i % 4 === 0 ? `<div class="photos"><img src="${LOGO}" style="height: 160px; width: 45%" alt=""><img src="${LOGO}" style="height: 160px; width: 45%" alt=""></div>` : ""}
${i % 5 === 0 ? `<table class="grid"><tbody>${Array.from({ length: 6 }, (_, r) => `<tr id="s${s}-i${i}-r${r}"><td>Row ${r}</td><td>${LOREM.slice(0, 60)}</td><td>Open</td></tr>`).join("")}</tbody></table>` : ""}
</div>`;
write("report-long", {
	"content.html": `
<div class="running-header"><img src="${LOGO}" style="height: 50px" alt=""></div>
<div class="running-footer"><p>Example Architects</p><p>Project 1234</p></div>
<div class="cover" id="cover"><h1>Site Report 12</h1>${para("Cover")}</div>
<div class="break-before" id="toc"><h2>Contents</h2><ul>${Array.from({ length: 8 }, (_, s) => `<li>Section ${s + 1}</li>`).join("")}</ul></div>
${Array.from({ length: 8 }, (_, s) => `<div class="section${s === 0 ? " break-before" : ""}" id="s${s + 1}"><h2>Section ${s + 1}</h2>${Array.from({ length: 12 }, (_, i) => item(s + 1, i + 1)).join("")}</div>`).join("")}`,
	"paged.css": BASE + `
@page { size: letter portrait; margin: 2cm 1.5cm 1.5cm;
	@bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 8pt; }
	@bottom-left { content: element(footer); font-size: 8pt; }
	@top-right { content: element(header); } }
@page :first { @top-right { content: none; } }
.running-footer { position: running(footer); font-size: 8pt; }
.running-header { position: running(header); }
.break-before { break-before: page; }
h1 { font-size: 28px; margin-bottom: 12px; } h2 { font-size: 20px; margin: 12px 0 8px; } h3 { font-size: 15px; margin: 8px 0 4px; }
p { margin-bottom: 6px; } li { margin-left: 18px; }
.item { padding-bottom: 8px; border-bottom: 1px solid #ccc; }
.photos { display: flex; gap: 12px; break-inside: avoid; margin: 6px 0; }
.grid { width: 100%; margin: 6px 0; } .grid td { border: 1px solid #999; padding: 4px; font-size: 12px; }
.grid tr { break-inside: avoid; }
`,
});
console.log("fixtures written");
