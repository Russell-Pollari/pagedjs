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
		html += `<div class="${RUNNING_HEADER_CLASS}">${page.header.html}</div>`;
	}
	if (page.footer && page.footer.html) {
		html += `<div class="${RUNNING_FOOTER_CLASS}">${page.footer.html}</div>`;
	}
	return html;
}
