// css-tree's generator loads source-map support even when no source map is
// asked for. The paginator never asks.
export class SourceMapGenerator {
	constructor() {
		throw new Error("Source maps are not available in the Part3 engine build");
	}
}
export default { SourceMapGenerator };
