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
		expect(html()).toContain("Showing 10 of 14 hazards: the largest with a reported figure. Hazards with no reported figure are not shown. The download lists all 14.");
	});
	it("keeps every hazard in the download", () => {
		expect(rankingExport(rows, meta).rows.length).toBe(14);
	});
	it("adds no line when there are 10 or fewer", () => {
		const h = renderToString(<HazardRanking ctx={ctx} title="t" measureLabel="Deaths" rows={rows.slice(0, 10)} meta={meta} source="s" scope="x" provisional={false} />);
		expect(h).not.toContain("Showing");
	});
});

// Alex, 2026-11-23: charts never draw zero or no-data rows.
describe("hazard chart, no zero or no-data rows", () => {
	const notReported = { value: null, valueState: "not_reported" as const, recordsReported: 0, recordsZeroConfirmed: 0, recordsNotReported: 3, recordsTotal: 3, recordsFlagged: 0 };
	const mixed: HazardRankingRow[] = [
		{ ...rows[0], hazardKey: "a", label: "Flood", cell: cell(40) },
		{ ...rows[0], hazardKey: "b", label: "Storm", cell: cell(0) },
		{ ...rows[0], hazardKey: "c", label: "Drought", cell: notReported },
	];
	const svg = (r: HazardRankingRow[]) =>
		renderToString(<HazardRanking ctx={ctx} title="t" measureLabel="Deaths" rows={r} meta={meta} source="s" scope="x" provisional={false} />);
	it("draws only hazards with a figure above zero", () => {
		const h = svg(mixed);
		const chart = h.match(/<svg[\s\S]*?<\/svg>/)![0];
		expect(chart).toContain("Flood");
		expect(chart).not.toContain("Storm");
		expect(chart).not.toContain("Drought");
		expect(h).toContain("Showing 1 of 3 hazards: the largest with a reported figure. Hazards with no reported figure are not shown. The download lists all 3.");
		expect(rankingExport(mixed, meta).rows.length).toBe(3);
	});
	it("says so in one line when no hazard has a figure", () => {
		expect(svg(mixed.slice(1))).toContain("No hazard in scope reports this figure.");
	});
});
