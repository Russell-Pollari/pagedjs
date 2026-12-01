// Behaviour checks that a page map cannot express: cancellation, structured
// warnings, and the immediate scheduler.
//   node part3/harness/checks.mjs [--engine dist/paged.js]
import fs from "node:fs";
import path from "node:path";
import { closeBrowser, getBrowser, readFixture, ROOT } from "./lib.mjs";

const engineArg = process.argv.indexOf("--engine");
const engine = engineArg > -1 ? process.argv[engineArg + 1] : "dist/paged.js";
const source = fs.readFileSync(path.resolve(ROOT, engine), "utf8");
const report = readFixture("report-long");
let failures = 0;
const check = (label, isOk, detail = "") => {
	if (!isOk) failures += 1;
	console.log(`${isOk ? "ok  " : "FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const open = async () => {
	const page = await (await getBrowser()).newPage();
	await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
	await page.setContent("<!doctype html><html><body style=\"margin:0\"><div id=\"measurer\"></div></body></html>");
	await page.addScriptTag({ content: source });
	return page;
};

// Aborting stops the layout: the promise rejects and no more pages appear.
{
	const page = await open();
	const result = await page.evaluate(async ({ html, pagedCss }) => {
		const previewer = new window.Paged.Previewer();
		const controller = new AbortController();
		let pagesAtAbort = 0;
		previewer.on("page", () => {
			if (previewer.chunker.total === 3 && !controller.signal.aborted) {
				pagesAtAbort = previewer.chunker.total;
				controller.abort();
			}
		});
		let errorName = null;
		try {
			await previewer.preview(html, [{ "f.css": pagedCss }], document.getElementById("measurer"), { signal: controller.signal });
		} catch (error) {
			errorName = error.name;
		}
		await new Promise((resolve) => setTimeout(resolve, 300));
		const pagesLater = document.querySelectorAll(".pagedjs_page").length;
		previewer.destroy();
		return { errorName, pagesAtAbort, pagesLater, pagesAfterDestroy: document.querySelectorAll(".pagedjs_page").length, stylesAfterDestroy: document.querySelectorAll("style[data-pagedjs-inserted-styles]").length };
	}, report);
	check("abort rejects with AbortError", result.errorName === "AbortError", JSON.stringify(result));
	check("abort stops adding pages", result.pagesLater <= result.pagesAtAbort + 1 && result.pagesLater < 20);
	check("destroy removes pages and inserted styles", result.pagesAfterDestroy === 0 && result.stylesAfterDestroy === 0);
	await page.close();
}

// A block that cannot fit on any page is reported on the result.
{
	const page = await open();
	const result = await page.evaluate(async () => {
		const previewer = new window.Paged.Previewer();
		const svg = "data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%223000%22/>";
		const html = `<p id="before">Before</p><img id="tall" src="${svg}" style="height: 3000px; width: 200px" alt=""><p id="after">After</p>`;
		const flow = await previewer.preview(html, [{ "f.css": "@page { size: letter; margin: 2cm; }" }], document.getElementById("measurer"));
		return { warnings: flow.warnings, pages: flow.total, hasMap: Array.isArray(flow.pageMap) && flow.pageMap.length === flow.total };
	});
	check("result carries a page map", result.hasMap);
	check("an unbreakable block taller than a page is reported", result.warnings.some((warning) => warning.code === "content-clipped"), JSON.stringify(result.warnings.map((warning) => `${warning.code}@p${warning.page}`)));
	await page.close();
}

// The immediate scheduler breaks pages identically, without waiting on frames.
{
	const timings = {};
	const maps = {};
	for (const schedule of ["frame", "immediate"]) {
		const page = await open();
		const result = await page.evaluate(async ({ html, pagedCss, schedule }) => {
			const previewer = new window.Paged.Previewer({ schedule });
			const started = performance.now();
			const flow = await previewer.preview(html, [{ "f.css": pagedCss }], document.getElementById("measurer"));
			return { ms: Math.round(performance.now() - started), map: flow.pageMap.map((entry) => entry.chars).join("/") };
		}, { ...report, schedule });
		timings[schedule] = result.ms;
		maps[schedule] = result.map;
		await page.close();
	}
	check("immediate scheduler gives the same pages", maps.frame === maps.immediate, `frame ${timings.frame}ms, immediate ${timings.immediate}ms`);
}

await closeBrowser();
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
