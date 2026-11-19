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

describe("disability and sex disaggregation (change request tracker, 2026-11-19)", () => {
	it("draws one bar per sex for the chosen effect, reported figures only", () => {
		const p = disabilityBySexPanel(ctx, IMPACT_PANELS_5TO16_FIXTURE.disabilityBySex, meta, common);
		expect(p.title).toBe("Disability and sex disaggregation");
		expect(p.exportData!.rows.map((r) => [r.label, r.value])).toEqual([["Female", 3], ["Male", 5], ["Other", null]]);
		const html = text(renderToString(<>{p.render!()}</>));
		expect(html).toContain("Deaths, people with a disability");
	});

	it("says so in words when no record has a disability breakdown, never 0", () => {
		const none = { effect: "deaths" as const, rows: [], coverage: { recordsWithBreakdown: 0, recordsTotal: 900 } };
		const html = text(renderToString(<>{disabilityBySexPanel(ctx, none, meta, common).render!()}</>));
		expect(html).toContain("No record in scope reports deaths by disability and sex.");
		expect(html).not.toMatch(/>0</);
	});

	it("sits beside the houses panel, after the sex and age estimate", () => {
		const page = impactDashboardPanels(ctx, IMPACT_PANELS_FIXTURE, "EXAMPLE DATA", { data: IMPACT_PANELS_5TO16_FIXTURE, country: "Angola" });
		const ids = page.filter((p) => !p.more).map((p) => p.id);
		expect(ids.indexOf("impact-disability")).toBe(ids.indexOf("impact-10") - 1);
	});
});
