// css-tree with only what the paginator uses: parse, walk, generate, clone.
// The full package also carries a lexer with every CSS property's grammar
// (mdn-data) and source-map support, about two thirds of the bundle, for
// validating CSS, which the paginator never does. The Part3 engine build
// resolves "css-tree" to this file.
import List from "css-tree/lib/common/List.js";
import createParser from "css-tree/lib/parser/create.js";
import createGenerator from "css-tree/lib/generator/create.js";
import createWalker from "css-tree/lib/walker/create.js";
import clone from "css-tree/lib/utils/clone.js";
import names from "css-tree/lib/utils/names.js";
import parserConfig from "css-tree/lib/syntax/config/parser.js";
import walkerConfig from "css-tree/lib/syntax/config/walker.js";

const config = Object.assign({}, parserConfig, walkerConfig);
const walk = createWalker(config);

export default {
	List,
	clone,
	parse: createParser(config),
	generate: createGenerator(config),
	walk,
	find: walk.find,
	findLast: walk.findLast,
	findAll: walk.findAll,
	keyword: names.keyword,
	property: names.property
};
