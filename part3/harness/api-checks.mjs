// Checks of the paginate() API itself.
//   node part3/harness/api-checks.mjs
import fs from "node:fs";
import path from "node:path";
import { closeBrowser, getBrowser, readBaseline, readFixture, ROOT, sameMap } from "./lib.mjs";

const paginateSource = fs.readFileSync(path.join(ROOT, "dist/part3-paginate.js"), "utf8");
let failures = 0;
const check = (label, isOk, detail = "") => {
	if (!isOk) failures += 1;
	console.log(`${isOk ? "ok  " : "FAIL"} ${label}${detail ? `  ${detail}` : ""}`);
};
const open = async () => {
	const page = await (await getBrowser()).newPage();
	await page.setViewport({ width: 1200, height: 800, deviceScaleFactor: 1 });
	await page.setContent("<!doctype html><html><body><div id=\"preview\"></div></body></html>");
	await page.addScriptTag({ content: paginateSource });
	return page;
};

// A page described as data lays out exactly like the same page written as CSS.
{
	const fixture = readFixture("cover-nested");
	const footer = fixture.html.match(/^<div class="cover-running-footer">(.*?)<\/div>\s*(?=<div style="position)/s);
	const html = fixture.html.slice(footer[0].length);
	const css = fixture.pagedCss.replace(/@page[\s\S]*?\n\.cover-running-footer \{[^}]*\}/, "");
	const page = await open();
	const result = await page.evaluate(async (req) => {
		const { pageMap, warnings } = await window.Part3Paginate.paginate(req);
		return { pageMap, warnings };
	}, {
		html,
		css,
		page: {
			size: "letter",
			margins: { top: "1.5cm", right: "2cm", bottom: "90px", left: "2cm" },
			footer: { html: footer[1], box: "bottom-center", style: "width: 100%; vertical-align: top;", elementStyle: "width: 100%; font-size: 10px;" },
		},
	});
	check("page config gives the same pages as @page CSS", sameMap(result.pageMap, readBaseline("cover-nested")) && !result.warnings.length, `${result.pageMap.length} pages`);
	await page.close();
}

// Page numbers and a header that skips the first page.
{
	const page = await open();
	const result = await page.evaluate(async () => {
		const html = Array.from({ length: 60 }, (_, i) => `<p id="p${i}">Paragraph ${i}. ${"Lorem ipsum dolor sit amet. ".repeat(12)}</p>`).join("");
		const out = await window.Part3Paginate.paginate({
			html,
			css: "body { font: 14px/1.4 Helvetica, Arial, sans-serif; } p { margin: 0 0 8px; }",
			page: {
				size: "a4",
				margins: { top: "2cm", right: "2cm", bottom: "2cm", left: "2cm" },
				header: { html: "<b>Header</b>", box: "top-right", skipFirst: true },
				pageNumbers: { box: "bottom-right", format: "Page {page} of {pages}" },
			},
		});
		const doc = out.frame.contentDocument;
		const pages = Array.from(doc.querySelectorAll(".pagedjs_page"));
		const numberOf = (pageElement) => {
			const box = pageElement.querySelector(".pagedjs_margin-bottom-right > .pagedjs_margin-content");
			return doc.defaultView.getComputedStyle(box, "::after").content;
		};
		// "shown" when the running header takes up space in its margin box.
		const headerOf = (pageElement) => {
			const header = pageElement.querySelector(".pagedjs_margin-top-right .p3-running-header");
			return header && header.getClientRects().length && header.offsetHeight > 0 ? "shown" : "hidden";
		};
		const found = { count: pages.length, firstHeader: headerOf(pages[0]), secondHeader: headerOf(pages[1]), number: numberOf(pages[1]), pageWidth: pages[0].offsetWidth, warnings: out.warnings };
		out.destroy();
		return found;
	});
	check("header skips the first page", result.firstHeader === "hidden" && result.secondHeader === "shown", JSON.stringify([result.firstHeader, result.secondHeader]));
	check("page numbers use the format", /Page/.test(result.number) && /counter\(page\)/.test(result.number), result.number);
	check("page size comes from the config", result.pageWidth === 794, `A4 is 794px wide, got ${result.pageWidth}`);
	await page.close();
}

// A footer taller than the bottom margin grows the margin; no footer leaves page 1 alone.
{
	const page = await open();
	const result = await page.evaluate(async () => {
		const html = Array.from({ length: 30 }, (_, i) => `<p id="p${i}">Paragraph ${i}. ${"Lorem ipsum dolor sit amet. ".repeat(12)}</p>`).join("");
		const base = { html, hostCss: "body { font: 14px/1.4 Helvetica, Arial, sans-serif; margin: 0 } p { margin: 0 0 8px; }" };
		const margins = { top: "2cm", right: "2cm", bottom: "1.5cm", left: "2cm" };
		const tall = await window.Part3Paginate.paginate({ ...base, page: { margins, footer: { html: "<p>One</p><p>Two</p><p>Three</p><p>Four</p><p>Five</p>", box: "bottom-center", style: "width: 100%; vertical-align: top;", elementStyle: "width: 100%;", className: "cover-running-footer", fitMargin: { gap: 30, min: 56.7 } } } });
		const footer = tall.frame.contentDocument.querySelector(".pagedjs_margin-bottom .cover-running-footer");
		const marginBox = tall.frame.contentDocument.querySelector(".pagedjs_margin-bottom");
		const none = await window.Part3Paginate.paginate({ ...base, page: { margins } });
		const firstPageText = none.frame.contentDocument.querySelector(".pagedjs_page_content").textContent.trim().length;
		const found = { bottom: tall.page.margins.bottom, footerHeight: footer.offsetHeight, boxHeight: marginBox.offsetHeight, noFooterBottom: none.page.margins.bottom, firstPageText, tallPages: tall.pageCount, nonePages: none.pageCount };
		tall.destroy();
		none.destroy();
		return found;
	});
	check("a tall footer grows the bottom margin to fit", Math.abs(parseFloat(result.bottom) - (result.footerHeight + 30)) < 1 && result.boxHeight >= result.footerHeight, JSON.stringify(result));
	check("no footer keeps the margin and fills page 1", result.noFooterBottom === "1.5cm" && result.firstPageText > 500);
	await page.close();
}

// Break hints written in the markup work with no CSS for the paginator to parse.
{
	const page = await open();
	const result = await page.evaluate(async () => {
		const block = (id, extra = "") => `<div id="${id}" ${extra}><p>${id}. ${"Lorem ipsum dolor sit amet. ".repeat(40)}</p></div>`;
		const html = block("a") + block("b", "data-break-before=\"page\"") + block("c") + block("d") + block("e", "style=\"break-inside: avoid\"") + block("f");
		const out = await window.Part3Paginate.paginate({
			html,
			hostCss: "body { font: 14px/1.4 Helvetica, Arial, sans-serif; } p { margin: 0 0 8px; }",
			page: { size: "letter", margins: { top: "2cm", right: "2cm", bottom: "2cm", left: "2cm" } },
		});
		const pageOf = (id) => out.pageMap.findIndex((entry) => new RegExp(`^${id}\\.`).test(entry.head)) + 1;
		const pagesHolding = (id) => Array.from(out.frame.contentDocument.querySelectorAll(".pagedjs_page")).filter((pageElement) => pageElement.querySelector(`[id="${id}"], [data-id="${id}"]`)).length;
		const found = { b: pageOf("b"), e: pagesHolding("e"), d: pagesHolding("d"), pages: out.pageCount, warnings: out.warnings };
		out.destroy();
		return found;
	});
	check("data-break-before=\"page\" starts a page", result.b === 2, JSON.stringify(result));
	check("inline break-inside: avoid keeps a block whole", result.e === 1 && !result.warnings.length);
	await page.close();
}

// Aborting rejects and leaves nothing behind; a new call replaces the shown frame.
{
	const fixture = readFixture("report-long");
	const page = await open();
	const result = await page.evaluate(async (req) => {
		const container = document.getElementById("preview");
		const controller = new AbortController();
		const pending = window.Part3Paginate.paginate({ ...req, container, signal: controller.signal });
		setTimeout(() => controller.abort(), 0);
		let errorName = null;
		try {
			await pending;
		} catch (error) {
			errorName = error.name;
		}
		const framesAfterAbort = document.querySelectorAll("iframe").length;
		const first = await window.Part3Paginate.paginate({ ...req, container });
		const second = await window.Part3Paginate.paginate({ ...req, container });
		return {
			errorName,
			framesAfterAbort,
			framesAfterTwo: container.querySelectorAll("iframe").length,
			isSecondShown: second.frame.isConnected && !first.frame.isConnected,
			hasMarkup: /pagedjs_page/.test(second.html) && second.css.length > 1000,
		};
	}, { html: fixture.html, css: fixture.pagedCss });
	check("abort rejects with AbortError and removes its frame", result.errorName === "AbortError" && result.framesAfterAbort === 0, JSON.stringify(result));
	check("a new layout replaces the shown frame", result.framesAfterTwo === 1 && result.isSecondShown);
	check("the result carries the paged markup and CSS", result.hasMarkup);
	await page.close();
}

await closeBrowser();
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
