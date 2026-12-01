// End to end against a running pdf-render: does the PDF break pages where
// the browser preview does?
//
// For each fixture the same request is laid out by paginate() in a hostile
// browser host page, and sent to pdf-render. The text on every page of the
// returned PDF (pdftotext) must start and end where the preview's page does.
//
//   PDF_RENDER_URL=http://localhost:8099 PDF_RENDER_TOKEN=... \
//     node part3/harness/pdf-trial.mjs [--engine part3|pagedjs] [fixture ...]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { closeBrowser, getBrowser, listFixtures, readFixture, ROOT } from "./lib.mjs";

const args = process.argv.slice(2);
const engineFlag = args.indexOf("--engine");
const engine = engineFlag > -1 ? args.splice(engineFlag, 2)[1] : "part3";
const names = args.length ? args : listFixtures();
const url = process.env.PDF_RENDER_URL || "http://localhost:8099";
const token = process.env.PDF_RENDER_TOKEN || "";
const paginateSource = fs.readFileSync(path.join(ROOT, "dist/part3-paginate.js"), "utf8");
const EDGE = 28;
const squash = (text) => text.normalize("NFKC").replace(/\s+/g, "");

// One request, used unchanged on both sides.
const request = (fixture) => ({
	html: `<div class="p3-host">${fixture.html}</div>`,
	css: `${fixture.pagedCss}\n${fixture.hostCss}`,
});

async function preview(fixture) {
	const page = await (await getBrowser()).newPage();
	await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
	try {
		await page.setContent(`<!doctype html><html><head><style>* { letter-spacing: 1px; } body { font-size: 22px; } td { padding: 20px; }</style></head>
<body><div style="height: 2000px"></div><div style="transform: scale(0.6); transform-origin: 0 0"><div id="preview"></div></div></body></html>`);
		await page.addScriptTag({ content: paginateSource });
		await page.evaluate(() => window.scrollTo(0, 1500));
		return await page.evaluate(async (req) => {
			const result = await window.Part3Paginate.paginate({ ...req, container: document.getElementById("preview") });
			const pages = Array.from(result.frame.contentDocument.querySelectorAll(".pagedjs_page_content")).map((content) => content.innerText);
			return { pages, warnings: result.warnings, ms: result.ms };
		}, request(fixture));
	} finally {
		await page.close();
	}
}

async function renderPdf(fixture) {
	const started = Date.now();
	const response = await fetch(`${url}/render`, {
		method: "POST",
		headers: { "Content-Type": "application/json", Accept: "application/pdf", "x-part3-custom-token": token },
		body: JSON.stringify({ ...request(fixture), engine, options: { preferCSSPageSize: true, printBackground: true } }),
	});
	if (!response.ok) {
		throw new Error(`pdf-render ${response.status}: ${(await response.text()).slice(0, 200)}`);
	}
	const file = path.join(os.tmpdir(), `p3-trial-${engine}-${fixture.name.replace(/\W+/g, "-")}.pdf`);
	fs.writeFileSync(file, Buffer.from(await response.arrayBuffer()));
	const count = Number(execFileSync("pdfinfo", [file]).toString().match(/Pages:\s+(\d+)/)[1]);
	const pages = Array.from({ length: count }, (_, i) => execFileSync("pdftotext", ["-f", String(i + 1), "-l", String(i + 1), "-raw", file, "-"]).toString());
	return { pages, file, ms: Date.now() - started };
}

let failures = 0;
console.log(`pdf-render engine: ${engine}`);
for (const name of names) {
	const fixture = readFixture(name);
	const shown = await preview(fixture);
	let pdf;
	try {
		pdf = await renderPdf(fixture);
	} catch (error) {
		failures += 1;
		console.log(`FAIL ${name}: ${error.message}`);
		continue;
	}
	const mismatches = [];
	if (shown.pages.length !== pdf.pages.length) {
		mismatches.push(`preview ${shown.pages.length} pages, PDF ${pdf.pages.length}`);
	}
	shown.pages.forEach((text, index) => {
		const expected = squash(text);
		const actual = squash(pdf.pages[index] || "");
		if (!expected) return;
		// The first words of a page can be an overlay pdftotext does not
		// extract (pale text in an absolutely positioned box), so the start
		// may be matched a little further in.
		const heads = [0, 40, 80].map((from) => expected.slice(from, from + EDGE)).filter((window) => window.length === EDGE);
		const head = heads[0] || expected.slice(0, EDGE);
		const tail = expected.slice(-EDGE);
		if (!heads.some((window) => actual.includes(window)) && !actual.includes(head)) mismatches.push(`p${index + 1} starts "${head}" in the preview, not in the PDF`);
		else if (!actual.includes(tail)) mismatches.push(`p${index + 1} ends "${tail}" in the preview, not in the PDF`);
	});
	if (mismatches.length || shown.warnings.length) failures += 1;
	console.log(`${mismatches.length ? "FAIL" : "ok  "} ${name.padEnd(28)} preview ${shown.pages.length}p ${String(shown.ms).padStart(4)}ms | PDF ${pdf.pages.length}p ${String(pdf.ms).padStart(5)}ms${mismatches.length ? "" : " | every page starts and ends at the same text"}`);
	mismatches.slice(0, 3).forEach((line) => console.log(`     ${line}`));
	if (shown.warnings.length) console.log("     preview warnings:", JSON.stringify(shown.warnings.slice(0, 2)));
}
await closeBrowser();
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
