import pagedMediaHandlers from "../modules/paged-media/index.js";
import generatedContentHandlers from "../modules/generated-content/index.js";
import filters from "../modules/filters/index.js";
import { Handlers as CoreHandlers } from "./handlers-core.js";

export let registeredHandlers = [...pagedMediaHandlers, ...generatedContentHandlers, ...filters];

export class Handlers extends CoreHandlers {
	constructor(chunker, polisher, caller) {
		super(chunker, polisher, caller, registeredHandlers);
	}
}

export function registerHandlers() {
	for (var i = 0; i < arguments.length; i++) {
		registeredHandlers.push(arguments[i]);
	}
}

export function initializeHandlers(chunker, polisher, caller) {
	let handlers = new Handlers(chunker, polisher, caller);
	return handlers;
}
