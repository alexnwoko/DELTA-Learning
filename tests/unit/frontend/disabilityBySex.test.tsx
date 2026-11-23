import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { disabilityBySexPanel } from "~/frontend/analytics/dashboard/panels/impact/DisabilityBySex";
import { impactDashboardPanels } from "~/frontend/analytics/dashboard/panels/impact/impactDashboardPanels";
import type { ViewContext } from "~/frontend/context";
import { IMPACT_PANELS_FIXTURE } from "~/utils/dashboard/impactPanels";
import { IMPACT_PANELS_5TO16_FIXTURE } from "~/utils/dashboard/impactPanels5to16";
import { createMockTranslator } from "~/utils/translator";

const ctx = { t: createMockTranslator(), lang: "en", url: (p: string) => `/en/${p}` } as unknown as ViewContext;
const common = { source: "DELTA Angola", scope: "Angola", provisional: false };
const meta = { method: "Sum per sex", notApplied: [] };
const text = (h: string) => h.replace(/<!-- -->/g, "");

describe("disability by sex and age (change request tracker, 2026-11-19; PD-DEC-128 item 4)", () => {
	it("draws the chosen effect by sex and by age group, reported figures only", () => {
		const p = disabilityBySexPanel(ctx, IMPACT_PANELS_5TO16_FIXTURE.disabilityBySex, meta, common);
		expect(p.title).toBe("Disability by sex and age");
		expect(p.exportData!.rows.map((r) => [r.series, r.label, r.value])).toEqual([
			["Sex", "Female", 3], ["Sex", "Male", 5], ["Sex", "Other", null], ["Age", "0-14", 2], ["Age", "15-64", 6],
		]);
		const html = text(renderToString(<>{p.render!()}</>));
		expect(html).toContain("Deaths, people with a disability");
	});

	it("says so in words when no record has a disability breakdown, never 0", () => {
		const none = { effect: "deaths" as const, rows: [], byAge: [], coverage: { recordsWithBreakdown: 0, recordsTotal: 900 }, ageCoverage: { recordsWithBreakdown: 0 } };
		const html = text(renderToString(<>{disabilityBySexPanel(ctx, none, meta, common).render!()}</>));
		expect(html).toContain("No record in scope reports deaths by disability and sex.");
		expect(html).not.toMatch(/>0</);
	});

	it("shows sex only, and says so, when no record splits disability by age", () => {
		const sexOnly = { ...IMPACT_PANELS_5TO16_FIXTURE.disabilityBySex, byAge: [], ageCoverage: { recordsWithBreakdown: 0 } };
		const html = text(renderToString(<>{disabilityBySexPanel(ctx, sexOnly, meta, common).render!()}</>));
		expect(html).toContain("No record in scope splits deaths of people with a disability by age.");
		expect(html).toContain("Female");
	});

	it("sits full width under the sex and age panel", () => {
		const page = impactDashboardPanels(ctx, IMPACT_PANELS_FIXTURE, "EXAMPLE DATA", { data: IMPACT_PANELS_5TO16_FIXTURE, country: "Angola" });
		const main = page.filter((p) => !p.more);
		const ids = main.map((p) => p.id);
		// The fixture has no estimate, so the disability panel follows the houses panel.
		expect(ids).not.toContain("impact-16");
		expect(ids.indexOf("impact-disability")).toBe(ids.indexOf("impact-10") + 1);
		expect(main.find((p) => p.id === "impact-disability")?.wide).toBe(true);
	});
});

// Off the page again (Alex, 2026-11-23: it repeats the Sex and Age
// Disaggregation panel); the panel itself is kept for checks.
describe("reported sex and age disaggregation", () => {
	const page = impactDashboardPanels(ctx, IMPACT_PANELS_FIXTURE, "EXAMPLE DATA", { data: IMPACT_PANELS_5TO16_FIXTURE, country: "Angola" }, true);
	const p16 = page.find((p) => p.id === "impact-16")!;

	it("is not on the page", () => {
		const onPage = impactDashboardPanels(ctx, IMPACT_PANELS_FIXTURE, "EXAMPLE DATA", { data: IMPACT_PANELS_5TO16_FIXTURE, country: "Angola" });
		expect(onPage.find((p) => p.id === "impact-16")).toBeUndefined();
	});

	it("keeps its title and the line on the measure select", () => {
		expect(p16.title).toBe("Reported sex and age disaggregation");
		expect(text(renderToString(<>{p16.render!()}</>))).toContain("The Measure select above switches the human effect shown.");
	});

	it("says so in one line when no record has a breakdown", async () => {
		const empty = {
			...IMPACT_PANELS_5TO16_FIXTURE,
			disaggregation: { ...IMPACT_PANELS_5TO16_FIXTURE.disaggregation, rows: [], coverage: { recordsWithBreakdown: 0, recordsTotal: 543 } },
		};
		const q = impactDashboardPanels(ctx, IMPACT_PANELS_FIXTURE, "EXAMPLE DATA", { data: empty, country: "Angola" }, true).find((x) => x.id === "impact-16")!;
		expect(text(renderToString(<>{q.render!()}</>))).toContain("No record in scope reports deaths by sex, age or disability.");
	});
});
