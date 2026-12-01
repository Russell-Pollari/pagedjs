// The paginator as it runs inside a document it owns: a host frame in the
// browser, or the page a server-side Chromium prints. Both load this same
// file and call run() with the same request, which is what makes a preview
// and its PDF break pages in the same places.

import BasePreviewer from "../polyfill/previewer-base.js";
import { HANDLERS } from "./handlers.js";
import { buildPageCss, buildRunningHtml, fitFooterMargin } from "./page-config.js";

const VERSION = "part3-1";
const active = new Map();

const loadStylesheet = (doc, href) =>
	new Promise((resolve) => {
		const link = doc.createElement("link");
		link.rel = "stylesheet";
		link.href = href;
		// The polisher takes over stylesheets it finds; this one is not its.
		link.setAttribute("data-pagedjs-ignore", "");
		link.onload = () => resolve(null);
		link.onerror = () => resolve({ code: "stylesheet-failed", message: `Stylesheet failed to load: ${href}` });
		doc.head.appendChild(link);
	});

const loadFont = async (doc, font) => {
	try {
		const source = font.url ? `url(${JSON.stringify(font.url)})` : font.source;
		const face = new doc.defaultView.FontFace(font.family, source, {
			weight: String(font.weight || "normal"),
			style: font.style || "normal"
		});
		await face.load();
		doc.fonts.add(face);
		return null;
	} catch (error) {
		return {
			code: "font-failed",
			message: `Font failed to load: ${font.family} ${font.weight || ""} ${font.style || ""}`.trim()
		};
	}
};

/**
 * Paginate a document into this window's body.
 * @param {object} request what to lay out
 * @param {string} request.html the document body
 * @param {string} [request.css] document CSS, parsed by the paginator
 * @param {object} [request.page] a PageConfig (see page-config.js); omit to use @page rules in `css`
 * @param {Array<{family: string, url: string, weight?: string|number, style?: string}>} [request.fonts] fonts to load before layout
 * @param {string[]} [request.stylesheets] stylesheet URLs to link, not parsed (web font CSS)
 * @param {string} [request.hostCss] CSS for the frame itself, not parsed (how pages are spaced on screen)
 * @param {string} [request.id] an id to abort this run by
 * @returns {Promise<object>} page count, page map, warnings, and the paged markup and CSS
 */
export async function run(request) {
	const doc = document;
	const started = performance.now();
	const warnings = [];
	const note = (warning) => warning && warnings.push(warning);

	if (request.hostCss) {
		const style = doc.createElement("style");
		style.setAttribute("data-pagedjs-ignore", "");
		style.textContent = request.hostCss;
		doc.head.appendChild(style);
	}

	const loads = [
		...(request.stylesheets || []).map((href) => loadStylesheet(doc, href)),
		...(request.fonts || []).map((font) => loadFont(doc, font))
	];
	(await Promise.all(loads)).forEach(note);

	const previewer = new BasePreviewer({ schedule: "immediate", handlers: HANDLERS });
	const controller = new AbortController();
	if (request.id) {
		active.set(request.id, controller);
	}

	// A footer-fitted bottom margin is measured here, with the document's
	// CSS and fonts in place, so a preview and a server render agree on it.
	let page = request.page;
	if (page && page.footer && page.footer.fitMargin) {
		const measuring = doc.createElement("style");
		measuring.setAttribute("data-pagedjs-ignore", "");
		measuring.textContent = request.css || "";
		doc.head.appendChild(measuring);
		await doc.fonts.ready;
		page = fitFooterMargin(page, doc);
		measuring.remove();
	}

	const sheets = [];
	if (request.css) {
		sheets.push({ "document.css": request.css });
	}
	if (page) {
		sheets.push({ "page.css": buildPageCss(page) });
	}
	const content = `${page ? buildRunningHtml(page) : ""}${request.html}`;

	try {
		const flow = await previewer.preview(content, sheets, doc.body, { signal: controller.signal });
		const inserted = Array.from(doc.querySelectorAll("style[data-pagedjs-inserted-styles]"));
		return {
			version: VERSION,
			pageCount: flow.total,
			pageMap: flow.pageMap,
			warnings: warnings.concat(flow.warnings),
			size: flow.size,
			page,
			html: previewer.chunker.pagesArea.outerHTML,
			css: inserted.map((style) => style.textContent).join("\n"),
			ms: Math.round(performance.now() - started)
		};
	} finally {
		request.id && active.delete(request.id);
	}
}

/**
 * Stop a run started with an id. Its promise rejects with an AbortError.
 * @param {string} id the request's id
 * @returns {void}
 */
export function abort(id) {
	const controller = active.get(id);
	controller && controller.abort();
}

export { VERSION as version, buildPageCss, buildRunningHtml };
