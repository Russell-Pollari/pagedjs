import BasePreviewer from "./previewer-base.js";
import { registeredHandlers, registerHandlers } from "../utils/handlers.js";

/**
 * The previewer with every handler Paged.js ships, plus any registered with
 * registerHandlers().
 */
class Previewer extends BasePreviewer {
	handlerList() {
		return this.settings.handlers || registeredHandlers;
	}

	registerHandlers() {
		return registerHandlers.apply(registerHandlers, arguments);
	}
}

export default Previewer;
