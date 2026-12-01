// A page described as data instead of as @page CSS. Callers that know their
// page size, margins, footer and page numbers pass them here, and the CSS the
// paginator needs is generated in one place, identically for a browser preview
// and a server render.

import pageSizes from "../polisher/sizes.js";

const RUNNING_FOOTER_CLASS = "p3-running-footer";
const RUNNING_HEADER_CLASS = "p3-running-header";
const MARGIN_BOXES = [
	"top-left-corner", "top-left", "top-center", "top-right", "top-right-corner",
	"left-top", "left-middle", "left-bottom",
	"right-top", "right-middle", "right-bottom",
	"bottom-left-corner", "bottom-left", "bottom-center", "bottom-right", "bottom-right-corner"
];

/**
 * @typedef {object} RunningElement
 * @property {string} html markup repeated on every page
 * @property {string} [box] the margin box it sits in, e.g. "bottom-center"
 * @property {string} [style] CSS declarations for the margin box
 * @property {string} [elementStyle] CSS declarations for the element itself
 * @property {boolean} [skipFirst] leave it off the first page
 * @property {string} [className] extra class names for the element
 * @property {{gap: number, min: number}} [fitMargin] footer only: grow the bottom
 *   margin to the footer's height plus `gap` px, never below `min` px or the
 *   configured bottom margin
 */

/**
 * @typedef {object} PageConfig
 * @property {string} [size] "letter", "a4", "legal", or a CSS size such as "8.5in 11in"
 * @property {"portrait"|"landscape"} [orientation] page orientation
 * @property {{top: string, right: string, bottom: string, left: string}} [margins] CSS lengths
 * @property {string} [background] page background colour
 * @property {RunningElement} [footer] repeated in a bottom margin box
 * @property {RunningElement} [header] repeated in a top margin box
 * @property {{box?: string, format?: string, style?: string, skipFirst?: boolean}} [pageNumbers]
 *   format uses {page} and {pages}, e.g. "Page {page} of {pages}"
 */

const classes = (base, element) => [base, element.className].filter(Boolean).join(" ");

const assertBox = (box) => {
	if (!MARGIN_BOXES.includes(box)) {
		throw new Error(`Unknown margin box "${box}"`);
	}
	return box;
};

// "Page {page} of {pages}" as a CSS content value.
const counterContent = (format) => {
	const parts = String(format).split(/(\{page\}|\{pages\})/).filter((part) => part !== "");
	return parts
		.map((part) => {
			if (part === "{page}") {
				return "counter(page)";
			}
			if (part === "{pages}") {
				return "counter(pages)";
			}
			return JSON.stringify(part);
		})
		.join(" ");
};

/**
 * The @page CSS for a page config.
 * @param {PageConfig} page the page
 * @returns {string} CSS
 */
export function buildPageCss(page = {}) {
	const margins = page.margins || {};
	const boxes = {};
	const firstBoxes = {};
	const rules = [];

	const addBox = (box, declarations, skipFirst) => {
		boxes[assertBox(box)] = `${boxes[box] || ""}${declarations}`;
		if (skipFirst) {
			firstBoxes[box] = "content: none;";
		}
	};

	if (page.footer && page.footer.html) {
		addBox(page.footer.box || "bottom-center", `content: element(p3-footer); ${page.footer.style || ""}`, page.footer.skipFirst);
		rules.push(`.${RUNNING_FOOTER_CLASS} { position: running(p3-footer); ${page.footer.elementStyle || ""} }`);
	}
	if (page.header && page.header.html) {
		addBox(page.header.box || "top-right", `content: element(p3-header); ${page.header.style || ""}`, page.header.skipFirst);
		rules.push(`.${RUNNING_HEADER_CLASS} { position: running(p3-header); ${page.header.elementStyle || ""} }`);
	}
	if (page.pageNumbers) {
		addBox(
			page.pageNumbers.box || "bottom-right",
			`content: ${counterContent(page.pageNumbers.format || "{page}")}; ${page.pageNumbers.style || ""}`,
			page.pageNumbers.skipFirst
		);
	}

	// Named sizes are matched case-sensitively by the parser ("A4", "letter").
	const requested = page.size || "letter";
	const named = Object.keys(pageSizes).find((name) => name.toLowerCase() === String(requested).toLowerCase());
	const size = [named || requested, page.orientation || "portrait"].join(" ");
	const marginDeclarations = ["top", "right", "bottom", "left"]
		.filter((side) => margins[side])
		.map((side) => `margin-${side}: ${margins[side]};`)
		.join(" ");
	const boxRules = (set) => Object.keys(set).map((box) => `@${box} { ${set[box]} }`).join("\n\t");

	const css = [
		`@page {\n\tsize: ${size};\n\t${marginDeclarations}\n\t${page.background ? `background-color: ${page.background};` : ""}\n\t${boxRules(boxes)}\n}`
	];
	if (Object.keys(firstBoxes).length) {
		css.push(`@page :first {\n\t${boxRules(firstBoxes)}\n}`);
	}
	return css.concat(rules).join("\n");
}

/**
 * The running elements a page config needs in the document, as markup to put
 * before the content.
 * @param {PageConfig} page the page
 * @returns {string} HTML
 */
export function buildRunningHtml(page = {}) {
	let html = "";
	if (page.header && page.header.html) {
		html += `<div class="${classes(RUNNING_HEADER_CLASS, page.header)}">${page.header.html}</div>`;
	}
	if (page.footer && page.footer.html) {
		html += `<div class="${classes(RUNNING_FOOTER_CLASS, page.footer)}">${page.footer.html}</div>`;
	}
	return html;
}

/**
 * The width of the page's content area as a CSS length.
 * @param {PageConfig} page the page
 * @returns {string} a calc() expression
 */
export function contentWidth(page = {}) {
	const requested = String(page.size || "letter");
	const name = Object.keys(pageSizes).find((key) => key.toLowerCase() === requested.toLowerCase());
	let width = requested.trim().split(/\s+/)[0];
	if (name) {
		const size = pageSizes[name];
		const side = page.orientation === "landscape" ? size.height : size.width;
		width = `${side.value}${side.unit}`;
	}
	const margins = page.margins || {};
	return `calc(${width} - ${margins.left || "0px"} - ${margins.right || "0px"})`;
}

/**
 * Resolve `footer.fitMargin`: measure the footer in the document it will be
 * laid out in, and return the page with its bottom margin grown to hold it.
 * Call once the document's CSS and fonts are in place.
 * @param {PageConfig} page the page
 * @param {Document} doc the document to measure in
 * @returns {PageConfig} the page to lay out with
 */
export function fitFooterMargin(page, doc) {
	const footer = page && page.footer;
	if (!footer || !footer.html || !footer.fitMargin) {
		return page;
	}
	const margins = page.margins || {};
	const probe = doc.createElement("div");
	probe.style.cssText = "position:absolute;visibility:hidden;left:0;top:0;";
	probe.innerHTML = `<div data-p3-margin style="height:${margins.bottom || "0px"}"></div>` +
		`<div data-p3-footer class="${classes("", footer)}" style="width:${contentWidth(page)};${footer.elementStyle || ""}">${footer.html}</div>`;
	doc.body.appendChild(probe);
	const configured = probe.querySelector("[data-p3-margin]").getBoundingClientRect().height;
	const height = probe.querySelector("[data-p3-footer]").getBoundingClientRect().height;
	probe.remove();
	const bottom = Math.max(footer.fitMargin.min || 0, configured, height + (footer.fitMargin.gap || 0));
	return Object.assign({}, page, { margins: Object.assign({}, margins, { bottom: `${bottom}px` }) });
}
