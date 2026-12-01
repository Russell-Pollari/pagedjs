// Builds the Part3 paginator:
//   dist/part3-engine.js        the engine, as a script for a host frame or a server page
//   dist/part3-paginate.esm.js  paginate(), with the engine embedded, for a bundler
//   dist/part3-paginate.js      the same as a UMD script (window.Part3Paginate)
import { rollup } from "rollup";
import { nodeResolve } from "@rollup/plugin-node-resolve";
import commonjs from "@rollup/plugin-commonjs";
import json from "@rollup/plugin-json";
import terser from "@rollup/plugin-terser";

import path from "node:path";

// The engine parses and regenerates CSS; it never validates it. See
// src/part3/csstree-lean.js.
const lean = () => ({
	name: "part3-lean-css-tree",
	resolveId(source, importer) {
		if (source === "css-tree" && importer && !importer.endsWith("csstree-lean.js")) {
			return path.resolve("src/part3/csstree-lean.js");
		}
		if (/^source-map(\/|$)/.test(source)) {
			return path.resolve("src/part3/source-map-stub.js");
		}
		return null;
	}
});

const base = () => [lean(), nodeResolve({ extensions: [".cjs", ".mjs", ".js"] }), commonjs({ include: "node_modules/**" }), json()];
const ENGINE_INPUT = "src/part3/engine-entry.js";
const VIRTUAL = "virtual:part3-engine-source";

// Bundles the engine and hands its source to paginate() as a string, so the
// frame runs exactly the code in dist/part3-engine.js.
const embedEngine = () => ({
	name: "embed-part3-engine",
	resolveId: (id) => (id === VIRTUAL ? `\0${VIRTUAL}` : null),
	async load(id) {
		if (id !== `\0${VIRTUAL}`) {
			return null;
		}
		const bundle = await rollup({ input: ENGINE_INPUT, plugins: [...base(), terser()] });
		const { output } = await bundle.generate({ format: "iife" });
		await bundle.close();
		return `export default ${JSON.stringify(output[0].code)};`;
	}
});

export default [
	{ input: ENGINE_INPUT, output: { file: "dist/part3-engine.js", format: "iife" }, plugins: base() },
	{ input: ENGINE_INPUT, output: { file: "dist/part3-engine.min.js", format: "iife" }, plugins: [...base(), terser()] },
	{
		input: "src/part3/paginate.js",
		output: [
			{ file: "dist/part3-paginate.esm.js", format: "es" },
			{ file: "dist/part3-paginate.js", format: "umd", name: "Part3Paginate" }
		],
		plugins: [embedEngine(), ...base()]
	}
];
