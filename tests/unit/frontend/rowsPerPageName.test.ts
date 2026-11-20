import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// WCAG 4.1.2 (G6-fix): the Disaster events list's rows-per-page control is a
// native select named by its visible label, not PrimeReact's dropdown, whose
// hidden select had no accessible name.
const src = readFileSync(
	join(process.cwd(), "app/frontend/disaster-event/DisasterEventsPage.tsx"),
	"utf8",
);

describe("Disaster events rows-per-page control", () => {
	it("is a select labelled by the visible 'Rows per page' text", () => {
		expect(src).toContain('id="disaster-events-rows-per-page"');
		expect(src).toContain('aria-labelledby="disaster-events-rows-per-page"');
	});

	it("no longer renders PrimeReact's dropdown element in the template", () => {
		expect(src).not.toMatch(
			/RowsPerPageDropdown:[\s\S]{0,400}options\.element/,
		);
	});
});
