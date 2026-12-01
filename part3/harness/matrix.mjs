// Lays every fixture out under different hosting conditions and compares each
// page map with the baseline (stock Paged.js 0.4.3 with the page at the
// viewport origin: what Part3's pdf-render produces).
//
//   node part3/harness/matrix.mjs [--engine dist/paged.js] [--set expected|stock-0.4.3]
//        [--schedule immediate] [--write-baseline] [fixture ...]
import { closeBrowser, describeMap, listFixtures, readBaseline, readFixture, runPreviewer, sameMap, writeBaseline } from "./lib.mjs";

const args = process.argv.slice(2);
const take = (flag, fallback) => (args.includes(flag) ? args.splice(args.indexOf(flag), 2)[1] : fallback);
const engine = take("--engine", "dist/paged.js");
const schedule = take("--schedule", undefined);
const set = take("--set", "expected");
const previewerOptions = schedule ? { schedule } : {};
const isWriting = args.includes("--write-baseline") && args.splice(args.indexOf("--write-baseline"), 1);
const names = args.length ? args : listFixtures();

const CONDITIONS = [
	{ label: "origin" },
	{ label: "left -5000", left: -5000 },
	{ label: "left -100000", left: -100000 },
	{ label: "top -50000", top: -50000 },
	{ label: "scrolled 1500", top: 1500, scroll: 1500 },
	{ label: "scale 0.5", scale: 0.5 },
	{ label: "scale 0.6", scale: 0.6 },
	{ label: "scale 0.75", scale: 0.75 },
	{ label: "scale 1.25", scale: 1.25 },
	{ label: "scale 1.5", scale: 1.5 },
];

let failures = 0;
for (const name of names) {
	const fixture = readFixture(name);
	if (isWriting) {
		const { map, warnings } = await runPreviewer(fixture, { engine });
		if (!map) {
			console.log(`${name}: NOT written`, warnings);
			failures += 1;
			continue;
		}
		writeBaseline(name, map, set);
		console.log(`${name}: ${set} ${map.length} pages (${describeMap(map)})${warnings.length ? `  !! ${warnings.join("; ")}` : ""}`);
		continue;
	}
	const baseline = readBaseline(name, set);
	console.log(`\n${name}  baseline: ${baseline ? `${baseline.length} pages` : "none"}`);
	for (const condition of CONDITIONS) {
		const { map, warnings, ms } = await runPreviewer(fixture, { engine, previewerOptions, ...condition });
		const isSame = sameMap(map, baseline);
		if (!isSame || warnings.length) failures += 1;
		const detail = isSame ? "" : map ? `  got ${map.length} pages (${describeMap(map).slice(0, 60)})` : "";
		console.log(`  ${isSame && !warnings.length ? "ok  " : "FAIL"} ${condition.label.padEnd(14)} ${String(ms).padStart(5)}ms${detail}${warnings.length ? `  ${warnings.length} warning(s): ${warnings[0]}` : ""}`);
	}
}
await closeBrowser();
console.log(failures ? `\n${failures} failing` : "\nall ok");
process.exit(failures ? 1 : 0);
