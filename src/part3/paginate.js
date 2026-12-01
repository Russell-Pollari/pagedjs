// paginate(): HTML and styles in, laid-out pages and a page map out.
//
// The layout runs in a frame this module creates, so nothing about the
// calling page can change it: not its CSS, not a zoom transform around the
// preview, not where the preview sits or how far the page is scrolled. The
// frame runs the same engine bundle a server render loads.

import engineSource from "virtual:part3-engine-source";
import { samePageMap } from "../utils/pagemap.js";

const FRAME_STYLE = "position:absolute;left:0;top:0;border:0;margin:0;padding:0;visibility:hidden;pointer-events:none;";
// Letter at 96dpi. The frame is resized to its pages once they are laid out.
const FRAME_WIDTH = 816;
const FRAME_HEIGHT = 1056;
let sequence = 0;

const abortError = () => new DOMException("Layout aborted", "AbortError");

const createFrame = (container) =>
	new Promise((resolve, reject) => {
		const frame = container.ownerDocument.createElement("iframe");
		frame.setAttribute("aria-hidden", "true");
		frame.setAttribute("tabindex", "-1");
		frame.setAttribute("data-part3-paginate", "");
		frame.style.cssText = `${FRAME_STYLE}width:${FRAME_WIDTH}px;height:${FRAME_HEIGHT}px;`;
		frame.srcdoc = "<!doctype html><html><head><meta charset=\"utf-8\"><style data-pagedjs-ignore>html,body{margin:0;padding:0}</style></head><body></body></html>";
		frame.addEventListener("load", () => resolve(frame), { once: true });
		frame.addEventListener("error", () => reject(new Error("The pagination frame failed to load")), { once: true });
		container.appendChild(frame);
	});

const loadEngine = (frame, engineUrl) =>
	new Promise((resolve, reject) => {
		const doc = frame.contentDocument;
		const script = doc.createElement("script");
		if (engineUrl) {
			script.src = engineUrl;
			script.onload = () => resolve();
			script.onerror = () => reject(new Error(`The pagination engine failed to load: ${engineUrl}`));
			doc.head.appendChild(script);
		} else {
			script.textContent = engineSource;
			doc.head.appendChild(script);
			resolve();
		}
	});

/**
 * @param {object} options what to lay out
 * @param {string} options.html the document body
 * @param {string} [options.css] document CSS
 * @param {object} [options.page] page size, margins, footer, header, page numbers (see page-config.js)
 * @param {Array} [options.fonts] `{family, url, weight, style}` to load before layout
 * @param {string[]} [options.stylesheets] stylesheet URLs to link in the frame (web font CSS)
 * @param {string} [options.hostCss] CSS for the frame itself: how pages are spaced and shadowed on screen
 * @param {Element} [options.container] where to show the pages. With it, the frame becomes
 *   visible there once layout finishes and replaces the frame from the previous call.
 *   Without it the frame stays hidden and the result's `html` and `css` are yours to place.
 * @param {AbortSignal} [options.signal] aborting it stops the layout
 * @param {string} [options.engineUrl] load the engine from a URL instead of the embedded copy
 * @returns {Promise<object>} `{ pageCount, pageMap, warnings, html, css, size, ms, frame, destroy }`
 */
export async function paginate(options) {
	const { container, signal, engineUrl } = options;
	if (signal && signal.aborted) {
		throw abortError();
	}
	const host = container || document.body;
	const id = `p3-${++sequence}`;
	const frame = await createFrame(host);
	const destroy = () => frame.remove();
	let onAbort;

	try {
		await loadEngine(frame, engineUrl);
		const engine = frame.contentWindow.Part3Engine;
		if (!engine) {
			throw new Error("The pagination engine did not start");
		}
		if (signal) {
			onAbort = () => engine.abort(id);
			signal.addEventListener("abort", onAbort, { once: true });
			if (signal.aborted) {
				throw abortError();
			}
		}

		const result = await engine.run({
			id,
			html: options.html,
			css: options.css,
			page: options.page,
			fonts: options.fonts,
			stylesheets: options.stylesheets,
			hostCss: options.hostCss
		});

		// Fit the frame to its pages, so a caller can show it as it is.
		const root = frame.contentDocument.documentElement;
		frame.style.width = `${Math.max(root.scrollWidth, 1)}px`;
		frame.style.height = `${Math.max(root.scrollHeight, 1)}px`;

		if (container) {
			// Swap in one step: the previous pages stay until these are ready.
			Array.from(container.querySelectorAll(":scope > iframe[data-part3-paginate]"))
				.filter((other) => other !== frame && other.dataset.part3Paginate === "shown")
				.forEach((other) => other.remove());
			frame.dataset.part3Paginate = "shown";
			frame.style.position = "static";
			frame.style.display = "block";
			frame.style.visibility = "visible";
			frame.style.pointerEvents = "auto";
			frame.removeAttribute("aria-hidden");
		}

		return Object.assign(result, { frame, destroy });
	} catch (error) {
		destroy();
		if (error && error.name === "AbortError") {
			throw abortError();
		}
		throw error;
	} finally {
		signal && onAbort && signal.removeEventListener("abort", onAbort);
	}
}

export { samePageMap };
export { buildPageCss, buildRunningHtml } from "./page-config.js";
