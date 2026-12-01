// Where the engine bundle's bytes come from, by package or source folder.
//   node part3/harness/bundle-size.mjs [input]
import { rollup } from "rollup";
import path from "node:path";
import config from "../rollup.config.js";

const target = config.find((entry) => entry.output && entry.output.file === "dist/part3-engine.min.js");
const bundle = await rollup({ input: process.argv[2] || target.input, plugins: target.plugins });
const { output } = await bundle.generate({ format: "iife" });
await bundle.close();
const groups = {};
for (const [id, info] of Object.entries(output[0].modules)) {
	const relative = path.relative(process.cwd(), id.replace(/^\0/, "").replace(/\?.*$/, ""));
	const match = relative.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
	const group = match ? match[1] : relative.split("/").slice(0, 3).join("/").replace(/\/[^/]+\.js$/, "");
	groups[group] = (groups[group] || 0) + info.renderedLength;
}
const total = output[0].code.length;
console.log(`total ${(total / 1024).toFixed(0)} KB minified`);
Object.entries(groups).sort((a, b) => b[1] - a[1]).slice(0, 14).forEach(([group, bytes]) => console.log(`${String((bytes / 1024).toFixed(0)).padStart(5)} KB  ${group}`));
