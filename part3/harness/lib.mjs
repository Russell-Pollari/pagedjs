// Runs a fixture through a paginator build in headless Chromium and returns
// its page map: where every page starts and ends.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer";
import { pageMap, samePageMap } from "../../src/utils/pagemap.js";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const FIXTURES = path.join(ROOT, "part3", "fixtures");
const BASELINES = path.join(ROOT, "part3", "baselines");

export function listFixtures() {
	const names = [];
	for (const dir of [FIXTURES, path.join(FIXTURES, "local")]) {
		if (!fs.existsSync(dir)) continue;
		for (const entry of fs.readdirSync(dir)) {
			if (fs.existsSync(path.join(dir, entry, "content.html"))) {
				names.push(dir === FIXTURES ? entry : `local/${entry}`);
			}
		}
	}
	return names;
}

export function readFixture(name) {
	const dir = path.join(FIXTURES, name);
	const read = (file) => (fs.existsSync(path.join(dir, file)) ? fs.readFileSync(path.join(dir, file), "utf8") : "");
	return { name, html: read("content.html"), pagedCss: read("paged.css"), hostCss: read("host.css") };
}

// "expected" is what this fork must produce. "stock-0.4.3" is what unmodified
// Paged.js 0.4.3 produces with the page at the viewport origin, kept for
// reference: part3/BASELINE_CHANGES.md explains every difference.
const baselinePath = (name, set = "expected") => path.join(BASELINES, set, name.startsWith("local/") ? "local" : "", `${path.basename(name)}.json`);
export function readBaseline(name, set) {
	const file = baselinePath(name, set);
	return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
}
export function writeBaseline(name, map, set) {
	const file = baselinePath(name, set);
	fs.mkdirSync(path.dirname(file), { recursive: true });
	fs.writeFileSync(file, JSON.stringify(map, null, "\t") + "\n");
}

export const pageMapInPage = pageMap;
export const sameMap = samePageMap;

export const describeMap = (map) => map.map((page) => page.chars).join("/");

let browserPromise;
export const getBrowser = () => (browserPromise ||= puppeteer.launch({ headless: true }));
export const closeBrowser = async () => browserPromise && (await browserPromise).close();

/**
 * @param {object} fixture from readFixture
 * @param {object} options
 * @param {string} options.engine path to a UMD build exposing `Paged.Previewer`
 * @param {number} [options.left] px offset of the layout container
 * @param {number} [options.top]
 * @param {number} [options.scale] scale transform around the container
 * @param {number} [options.scroll] page scroll before layout
 * @param {object} [options.previewerOptions] passed to `new Previewer()`
 */
export async function runPreviewer(fixture, { engine, left = 0, top = 0, scale = 1, scroll = 0, previewerOptions = {} }) {
	const browser = await getBrowser();
	const page = await browser.newPage();
	await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
	const warnings = [];
	page.on("console", (message) => {
		if (["warn", "error", "warning"].includes(message.type())) warnings.push(message.text().slice(0, 120));
	});
	page.on("pageerror", (error) => warnings.push(`pageerror: ${error.message}`));
	try {
		await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${fixture.hostCss}</style></head>
<body style="margin: 0"><div style="transform: scale(${scale}); transform-origin: 0 0; height: 8000px">
<div style="position: absolute; left: ${left}px; top: ${top}px; visibility: hidden"><div class="p3-host" id="measurer"></div></div>
</div></body></html>`);
		await page.addScriptTag({ content: fs.readFileSync(path.resolve(ROOT, engine), "utf8") });
		await page.evaluate((y) => window.scrollTo(0, y), scroll);
		const started = Date.now();
		const { map, structured, clipped } = await page.evaluate(
			async ({ html, pagedCss, mapSource, previewerOptions }) => {
				const previewer = new window.Paged.Previewer(previewerOptions);
				const target = document.getElementById("measurer");
				const flow = await previewer.preview(html, [{ "fixture.css": pagedCss }], target);
				// Independent of the engine's own warnings: text that is in a
				// page's DOM but past the page area is cut off in the output.
				const clipped = [];
				target.querySelectorAll(".pagedjs_page").forEach((pageElement, index) => {
					const area = pageElement.querySelector(".pagedjs_page_content");
					const edge = area.getBoundingClientRect();
					const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
					const range = document.createRange();
					let node;
					while ((node = walker.nextNode())) {
						if (!node.textContent.trim()) continue;
						range.selectNodeContents(node);
						const isCut = Array.from(range.getClientRects()).some((rect) => rect.width && (rect.left >= edge.right || rect.top >= edge.bottom - 1));
						if (isCut) {
							clipped.push(`lost text p${index + 1}: "${node.textContent.trim().slice(0, 28)}"`);
							break;
						}
					}
				});
				return {
					clipped,
					map: new Function(`return (${mapSource})(arguments[0])`)(target),
					structured: (flow.warnings || []).map((warning) => `${warning.code} p${warning.page}${warning.id ? ` #${warning.id}` : ""}`),
				};
			},
			{ html: fixture.html, pagedCss: fixture.pagedCss, mapSource: pageMapInPage.toString().replace(/^export\s+/, ""), previewerOptions }
		);
		return { map, warnings: [...clipped, ...warnings, ...structured], ms: Date.now() - started };
	} catch (error) {
		return { map: null, warnings: [...warnings, `threw: ${error.message.split("\n")[0]}`], ms: 0 };
	} finally {
		await page.close();
	}
}
