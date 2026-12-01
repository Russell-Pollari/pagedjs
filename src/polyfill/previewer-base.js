import EventEmitter from "event-emitter";

import Hook from "../utils/hook.js";
import Chunker from "../chunker/chunker.js";
import Polisher from "../polisher/polisher.js";

import { Handlers } from "../utils/handlers-core.js";
import { pageMap } from "../utils/pagemap.js";

/**
 * The previewer without a built-in list of handlers: the features of CSS
 * Paged Media it supports are the handler classes passed as
 * `options.handlers`. A build that imports only this file bundles only the
 * handlers it names. `Previewer` (previewer.js) adds the full default list.
 */
class BasePreviewer {
	constructor(options) {
		// this.preview = this.getParams("preview") !== "false";

		this.settings = options || {};

		// Process styles
		this.polisher = new Polisher(false);

		// Chunk contents
		this.chunker = new Chunker(undefined, undefined, this.settings);

		// Hooks
		this.hooks = {};
		this.hooks.beforePreview = new Hook(this);
		this.hooks.afterPreview = new Hook(this);

		// default size
		this.size = {
			width: {
				value: 8.5,
				unit: "in"
			},
			height: {
				value: 11,
				unit: "in"
			},
			format: undefined,
			orientation: undefined
		};

		this.chunker.on("page", (page) => {
			this.emit("page", page);
		});

		this.chunker.on("rendering", () => {
			this.emit("rendering", this.chunker);
		});
	}

	initializeHandlers() {
		let handlers = new Handlers(this.chunker, this.polisher, this, this.handlerList());

		handlers.on("size", (size) => {
			this.size = size;
			this.emit("size", size);
		});

		handlers.on("atpages", (pages) => {
			this.atpages = pages;
			this.emit("atpages", pages);
		});

		return handlers;
	}

	/**
	 * The handler classes this previewer runs.
	 * @returns {Array<Function>} handler classes
	 */
	handlerList() {
		return this.settings.handlers || [];
	}

	getParams(name) {
		let param;
		let url = new URL(window.location);
		let params = new URLSearchParams(url.search);
		for(var pair of params.entries()) {
			if(pair[0] === name) {
				param = pair[1];
			}
		}

		return param;
	}

	wrapContent() {
		// Wrap body in template tag
		let body = document.querySelector("body");

		// Check if a template exists
		let template;
		template = body.querySelector(":scope > template[data-ref='pagedjs-content']");

		if (!template) {
			// Otherwise create one
			template = document.createElement("template");
			template.dataset.ref = "pagedjs-content";
			template.innerHTML = body.innerHTML;
			body.innerHTML = "";
			body.appendChild(template);
		}

		return template.content;
	}

	removeStyles(doc=document) {
		// Get all stylesheets
		const stylesheets = Array.from(doc.querySelectorAll("link[rel='stylesheet']:not([data-pagedjs-ignore], [media~='screen'])"));
		// Get inline styles
		const inlineStyles = Array.from(doc.querySelectorAll("style:not([data-pagedjs-inserted-styles], [data-pagedjs-ignore], [media~='screen'])"));
		const elements = [...stylesheets, ...inlineStyles];
		return elements
			// preserve order
			.sort(function (element1, element2) {
				const position = element1.compareDocumentPosition(element2);
				if (position === Node.DOCUMENT_POSITION_PRECEDING) {
					return 1;
				} else if (position === Node.DOCUMENT_POSITION_FOLLOWING) {
					return -1;
				}
				return 0;
			})
			// extract the href
			.map((element) => {
				if (element.nodeName === "STYLE") {
					const obj = {};
					obj[window.location.href] = element.textContent;
					element.remove();
					return obj;
				}
				if (element.nodeName === "LINK") {
					element.remove();
					return element.href;
				}
				// ignore
				console.warn(`Unable to process: ${element}, ignoring.`);
			});
	}

	/**
	 * @param {string|Node} content the document to paginate
	 * @param {Array} stylesheets urls, or objects of {name: cssText}
	 * @param {Element} renderTo where the pages are built
	 * @param {object} [options] options for this run
	 * @param {AbortSignal} [options.signal] aborting it stops the layout; the promise rejects with an AbortError
	 * @returns {Promise<Chunker>} the flow, with `pageMap` and `warnings`
	 */
	async preview(content, stylesheets, renderTo, options = {}) {
		const signal = options.signal;
		const onAbort = () => this.chunker.abort();
		if (signal) {
			if (signal.aborted) {
				this.chunker.abort();
			}
			signal.addEventListener("abort", onAbort, { once: true });
		}
		try {
			return await this.runPreview(content, stylesheets, renderTo);
		} finally {
			signal && signal.removeEventListener("abort", onAbort);
		}
	}

	/**
	 * Remove everything a preview added to the document: the pages and the
	 * stylesheets the polisher inserted.
	 * @returns {void}
	 */
	destroy() {
		this.chunker.abort();
		this.chunker.pagesArea && this.chunker.destroy();
		this.polisher.styleEl && this.polisher.destroy();
	}

	async runPreview(content, stylesheets, renderTo) {

		await this.hooks.beforePreview.trigger(content, renderTo);

		if (!content) {
			content = this.wrapContent();
		}

		if (!stylesheets) {
			stylesheets = this.removeStyles();
		}

		this.polisher.setup();

		this.handlers = this.initializeHandlers();

		await this.polisher.add(...stylesheets);
		this.chunker.throwIfAborted();

		let startTime = performance.now();

		// Render flow
		let flow = await this.chunker.flow(content, renderTo);

		let endTime = performance.now();

		flow.performance = (endTime - startTime);
		flow.size = this.size;
		flow.pageMap = pageMap(this.chunker.pagesArea);

		this.emit("rendered", flow);

		await this.hooks.afterPreview.trigger(flow.pages);

		return flow;
	}
}

EventEmitter(BasePreviewer.prototype);

export default BasePreviewer;
