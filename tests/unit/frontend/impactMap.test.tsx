import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ImpactMap, toMapArea } from "~/frontend/analytics/dashboard/panels/impact/ImpactMap";
import type { ViewContext } from "~/frontend/context";
import type { PanelCell } from "~/utils/dashboard/impactPanels";
import type { ImpactMapPayload } from "~/utils/dashboard/impactMap";
import { createMockTranslator } from "~/utils/translator";

const ctx = { t: createMockTranslator(), lang: "en", url: (p: string) => `/en/${p}` } as unknown as ViewContext;
const text = (html: string) => html.replace(/<!-- -->/g, "");
const cell = (value: number | null, valueState: PanelCell["valueState"], flagged = 0): PanelCell => ({
	value,
	valueState,
	recordsReported: valueState === "reported" ? 3 : 0,
	recordsZeroConfirmed: valueState === "zero_confirmed" ? 2 : 0,
	recordsNotReported: 5,
	recordsTotal: 10,
	recordsFlagged: flagged,
});
const square = { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]] };
const MAP: ImpactMapPayload = {
	areas: [
		{ divisionId: "a", name: "Luanda", geojson: square, labelPoint: [0.5, 0.5], deaths: cell(120, "reported", 1), dwellingsDestroyed: cell(40, "reported"), dwellingsDamaged: cell(null, "not_reported") },
		{ divisionId: "b", name: "Cunene", geojson: null, labelPoint: null, deaths: cell(0, "zero_confirmed"), dwellingsDestroyed: cell(null, "not_reported"), dwellingsDamaged: cell(9, "reported") },
	],
	recordsWithoutDivision: 4,
	multiDivisionRecords: 7,
	legend: {
		shading: "Number of deaths",
		bars: ["Dwellings destroyed", "Dwellings damaged"],
		note: "Sub-national figures. Not a Sendai indicator value.",
	},
	meta: { method: "Sum per division", notApplied: [] },
};

describe("map M0 areas", () => {
	it("shade by deaths, with no dwelling bars (change request tracker, 2026-11-19)", () => {
		const a = toMapArea(MAP.areas[0]);
		expect(a.total).toBe(120);
		expect(a.valueState).toBe("reported");
		expect(a.recordsFlagged).toBe(1);
		expect(a.parts).toEqual([]);
	});

	it("keep a confirmed zero as 0 with its state, never a missing figure", () => {
		const b = toMapArea(MAP.areas[1]);
		expect(b.total).toBe(0);
		expect(b.valueState).toBe("zero_confirmed");
	});
});

describe("map M0 words", () => {
	const html = text(renderToString(<ImpactMap ctx={ctx} map={MAP} scope={{ tenant: "Angola", audience: "public" }} />));

	it("carries no notes and no dwelling bars (change request tracker, 2026-11-19)", () => {
		expect(html).not.toContain("Sub-national figures.");
		expect(html).not.toContain("records in scope have no division");
		expect(html).not.toContain("Dwellings destroyed");
		expect(html).not.toMatch(/\b(A-2|B-3|B-4)\b/);
	});

	it("offers every area, mapped or not, as a table that prints open", () => {
		expect(html).toContain("Map data as a table");
		expect(html).toContain('data-print="expand"');
		expect(html.match(/<th scope="row"/g)!.length).toBe(2);
	});
});
