// The parts of CSS Paged Media the Part3 engine supports. Part3 documents use
// page size and margins, a first-page rule, margin boxes with running
// elements and page counters, forced breaks and break-inside: avoid.
//
// Left out, with what each would add:
//   Footnotes             float: footnote
//   StringSets            string-set / string()
//   TargetCounters/Text   target-counter() / target-text()
//   NthOfType, Following  rewriting :nth-of-type and sibling selectors so they
//                         keep matching after an element is split over pages
//   PositionFixed         repeating position: fixed elements on every page
//   PageCounterIncrement  counter-increment: page inside @page
// Add one back by importing it here; nothing else changes.
import AtPage from "../modules/paged-media/atpage.js";
import Breaks from "../modules/paged-media/breaks.js";
import PrintMedia from "../modules/paged-media/print-media.js";
import Splits from "../modules/paged-media/splits.js";
import Counters from "../modules/paged-media/counters.js";
import Lists from "../modules/paged-media/lists.js";
import RunningHeaders from "../modules/generated-content/running-headers.js";
import WhiteSpaceFilter from "../modules/filters/whitespace.js";
import CommentsFilter from "../modules/filters/comments.js";
import ScriptsFilter from "../modules/filters/scripts.js";
import UndisplayedFilter from "../modules/filters/undisplayed.js";

export const HANDLERS = [
	PrintMedia,
	AtPage,
	Breaks,
	Splits,
	Counters,
	Lists,
	RunningHeaders,
	WhiteSpaceFilter,
	CommentsFilter,
	ScriptsFilter,
	UndisplayedFilter
];
