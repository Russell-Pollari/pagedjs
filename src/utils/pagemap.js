/**
 * Where every page starts and ends, in a form that can be compared between
 * two runs (a browser preview and a server render): each page is the span of
 * the document's text it holds, with whitespace ignored. The first and last
 * element ids on the page make a difference readable.
 * @param {Element} root an element containing the rendered `.pagedjs_page`s
 * @returns {Array<{page: number, start: number, chars: number, firstId: string, lastId: string, head: string}>} one entry per page
 */
export function pageMap(root) {
	let start = 0;
	return Array.from(root.querySelectorAll(".pagedjs_page")).map((page, index) => {
		const content = page.querySelector(".pagedjs_page_content");
		const text = content ? content.textContent.replace(/\s+/g, "") : "";
		const ids = content
			? Array.from(content.querySelectorAll("[id]")).map((element) => element.id).filter(Boolean)
			: [];
		const entry = {
			page: index + 1,
			start,
			chars: text.length,
			firstId: ids[0] || null,
			lastId: ids[ids.length - 1] || null,
			head: text.slice(0, 24)
		};
		start += text.length;
		return entry;
	});
}

/**
 * Whether two page maps break in the same places.
 * @param {Array} a a page map
 * @param {Array} b a page map
 * @returns {boolean} true when every page holds the same span of text
 */
export function samePageMap(a, b) {
	return !!a && !!b && a.length === b.length &&
		a.every((page, i) => page.start === b[i].start && page.chars === b[i].chars);
}
