import { describe, expect, it } from "vitest";
import { renderToString } from "react-dom/server";
import { HazardRanking, HAZARD_TOP_N, rankingExport } from "~/frontend/analytics/dashboard/panels/impact/HazardRanking";
import type { HazardRankingRow } from "~/utils/dashboard/impactPanels";
import { createMockTranslator } from "~/utils/translator";
import type { ViewContext } from "~/frontend/context";

// The hazard chart draws the 10 largest hazards (Alex, 2026-11-22); the
// download keeps every hazard, and a line says how many are not drawn.
const cell = (v: number) => ({ value: v, valueState: "reported" as const, recordsReported: 1, recordsZeroConfirmed: 0, recordsNotReported: 0, recordsTotal: 1, recordsFlagged: 0 });
const rows: HazardRankingRow[] = Array.from({ length: 14 }, (_, i) => ({
	hazardKey: `h${i}`,
	level: "hazard" as const,
	hipTypeId: "1042",
	label: `Hazard ${String(i).padStart(2, "0")}`,
	cell: cell(i + 1),
}));
const meta = { method: "m", coverage: "c", notApplied: [] };
const ctx = { t: createMockTranslator(), lang: "en", url: (p: string) => `/en/${p}` } as unknown as ViewContext;
const html = () =>
	renderToString(<HazardRanking ctx={ctx} title="Disaster impacts by hazard (Top 10)" measureLabel="Deaths" rows={rows} meta={meta} source="s" scope="x" provisional={false} />);

describe("hazard chart, top 10", () => {
	it("draws the 10 largest hazards only (the data table keeps all)", () => {
		const h = html().match(/<svg[\s\S]*?<\/svg>/)![0];
		expect(HAZARD_TOP_N).toBe(10);
		expect(h).toContain("Hazard 13");
		expect(h).toContain("Hazard 04");
		expect(h).not.toContain("Hazard 03");
	});
	it("says how many hazards are not drawn", () => {
		expect(html()).toContain("Top 10 of 14 hazards. The download lists all 14.");
	});
	it("keeps every hazard in the download", () => {
		expect(rankingExport(rows, meta).rows.length).toBe(14);
	});
	it("adds no line when there are 10 or fewer", () => {
		const h = renderToString(<HazardRanking ctx={ctx} title="t" measureLabel="Deaths" rows={rows.slice(0, 10)} meta={meta} source="s" scope="x" provisional={false} />);
		expect(h).not.toContain("Top 10 of");
	});
});
