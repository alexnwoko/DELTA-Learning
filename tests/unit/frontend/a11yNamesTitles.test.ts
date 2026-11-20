import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// G6-fix (PD-DEC-103): axe-core found filter selects with no accessible name
// (WCAG 4.1.2) and data-entry pages with no title (WCAG 2.4.2).
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("data-entry filter selects have accessible names", () => {
	const cases: [string, string[]][] = [
		[
			"app/frontend/components/DisasterRecordsFilter.tsx",
			["recordStatus", "sectorId", "subSectorId"],
		],
		[
			"app/frontend/components/list-page-disasterevents-filters.tsx",
			["recordStatus"],
		],
	];
	for (const [file, ids] of cases) {
		for (const id of ids) {
			it(`${file}: #${id} is labelled by its visible label`, () => {
				const src = read(file);
				expect(src).toMatch(
					new RegExp(`id="${id}"\\s+aria-labelledby="${id}-label"`),
				);
				expect(src).toContain(
					`className="dts-form-component__label" id="${id}-label"`,
				);
			});
		}
	}
});

describe("data-entry pages have a title", () => {
	const routes: [string, string[]][] = [
		["app/routes/$lang+/disaster-event+/_index.tsx", ["disaster_events"]],
		[
			"app/routes/$lang+/_authenticated+/hazardous-event+/new.tsx",
			["hazardous_events.add"],
		],
		[
			"app/routes/$lang+/disaster-record+/edit.$id.tsx",
			["disaster_records.add", "disaster_records.edit"],
		],
	];
	for (const [file, codes] of routes) {
		it(`${file} exports meta with a title`, () => {
			const src = read(file);
			expect(src).toMatch(/export const meta: MetaFunction/);
			expect(src).toMatch(/title: htmlTitle\(/);
			for (const code of codes) expect(src).toContain(`code: "${code}"`);
		});
	}
});
