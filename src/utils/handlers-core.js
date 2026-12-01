import EventEmitter from "event-emitter";
import pipe from "event-emitter/pipe.js";

/**
 * Instantiates a list of handler classes and forwards their events.
 */
export class Handlers {
	constructor(chunker, polisher, caller, list) {
		(list || []).forEach((Handler) => {
			let handler = new Handler(chunker, polisher, caller);
			pipe(handler, this);
		});
	}
}

EventEmitter(Handlers.prototype);
