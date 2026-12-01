// The Phase 2 gate. Each fixture is laid out twice:
//   server: a blank page loads dist/part3-engine.js and calls run(), as a
//           server-side Chromium would before printing;
//   client: paginate() from dist/part3-paginate.js inside a hostile host page
//           (app CSS that restyles everything, a zoomed and offset container,
//           the page scrolled).
// The two page maps must be identical, and equal to the expected baseline.
//
//   node part3/harness/parity.mjs [fixture ...]
import fs from "node:fs";
import path from "node:path";
import { closeBrowser, describeMap, getBrowser, listFixtures, readBaseline, readFixture, ROOT, sameMap } from "./lib.mjs";

const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const engineSource = read("dist/part3-engine.js");
const paginateSource = read("dist/part3-paginate.js");
const names = process.argv.slice(2).length ? process.argv.slice(2) : listFixtures();

// Styles an app might have that would wreck a layout sharing its document.
const HOSTILE_CSS = `
* { box-sizing: border-box; letter-spacing: 1px; }
body { font-size: 22px; line-height: 2; font-family: Georgia, serif; }
div { margin: 3px; } p { padding: 9px; } table { border-spacing: 12px; border-collapse: separate; }
td { padding: 20px; } img { height: 300px !important; }
`;

// Fixture host CSS is written for a ".p3-host" ancestor; give it one.
const request = (fixture) => ({
	html: `<div class="p3-host">${fixture.html}</div>`,
	css: fixture.pagedCss,
	hostCss: fixture.hostCss,
});

const open = async () => {
	const page = await (await getBrowser()).newPage();
	await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
	return page;
};

async function runServer(fixture) {
	const page = await open();
	try {
		await page.setContent("<!doctype html><html><head><meta charset=\"utf-8\"></head><body></body></html>");
		await page.addScriptTag({ content: engineSource });
		return await page.evaluate((req) => window.Part3Engine.run(req), request(fixture));
	} finally {
		await page.close();
	}
}

async function runClient(fixture) {
	const page = await open();
	try {
		await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${HOSTILE_CSS}</style></head>
<body><div style="height: 3000px">App content</div>
<div style="transform: scale(0.6); transform-origin: 0 0; position: relative; left: -4000px"><div id="preview"></div></div>
<div style="height: 6000px"></div></body></html>`);
		await page.addScriptTag({ content: paginateSource });
		await page.evaluate(() => window.scrollTo(0, 2500));
		return await page.evaluate(async (req) => {
			const container = document.getElementById("preview");
			const result = await window.Part3Paginate.paginate({ ...req, container });
			const frame = result.frame;
			return {
				pageCount: result.pageCount,
				pageMap: result.pageMap,
				warnings: result.warnings,
				ms: result.ms,
				isShown: frame.isConnected && frame.style.visibility === "visible" && frame.parentElement === container,
				frameHeight: frame.offsetHeight,
				// The app's document must be untouched by the layout.
				leakedStyles: document.querySelectorAll("style[data-pagedjs-inserted-styles]").length,
				leakedPages: document.querySelectorAll(".pagedjs_page").length,
			};
		}, request(fixture));
	} finally {
		await page.close();
	}
}

let failures = 0;
for (const name of names) {
	const fixture = readFixture(name);
	const expected = readBaseline(name);
	const server = await runServer(fixture);
	const client = await runClient(fixture);
	const isParity = sameMap(server.pageMap, client.pageMap);
	const isExpected = sameMap(server.pageMap, expected);
	const isClean = client.leakedStyles === 0 && client.leakedPages === 0 && client.isShown;
	const warnings = [...server.warnings, ...client.warnings];
	if (!isParity || !isClean || warnings.length) failures += 1;
	console.log(`${isParity && isClean && !warnings.length ? "ok  " : "FAIL"} ${name.padEnd(28)} server ${server.pageCount}p ${String(server.ms).padStart(4)}ms | client ${client.pageCount}p ${String(client.ms).padStart(4)}ms | parity ${isParity ? "yes" : "NO"} | ${isExpected ? "matches expected" : "differs from expected (wrapper)"} | isolated ${isClean ? "yes" : "NO"}`);
	if (!isParity) {
		console.log(`     server ${describeMap(server.pageMap).slice(0, 70)}\n     client ${describeMap(client.pageMap).slice(0, 70)}`);
	}
	if (warnings.length) console.log("     warnings:", JSON.stringify(warnings.slice(0, 3)));
}
await closeBrowser();
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
