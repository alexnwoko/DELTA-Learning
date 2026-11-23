import { readFileSync } from "node:fs";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { hazardTreeWithRecords } from "~/frontend/analytics/dashboard/hazardTreeView";
import { HazardRail } from "~/frontend/analytics/dashboard/HazardRail";
import type { ViewContext } from "~/frontend/context";
import type { HazardTree } from "~/frontend/geoportal/GeoFilterBar";
import { createMockTranslator } from "~/utils/translator";

// PD-DEC-164 (Alex, 2026-11-23): "yes, hide hazards with no records".
const ctx = { t: createMockTranslator(), lang: "en", url: (p: string) => `/en/${p}` } as unknown as ViewContext;
const TREE = {
	types: [
		{ id: "1037", name: "Biological", recordCountSubtree: 4 },
		{ id: "1038", name: "Chemical", recordCountSubtree: 0 },
		{ id: "1040", name: "Extraterrestrial", recordCountSubtree: 0 },
	],
	clusters: [
		{ id: "1046", name: "Insect-related Diseases", recordCountSubtree: 4, typeId: "1037" },
		{ id: "1052", name: "Plant Diseases", recordCountSubtree: 0, typeId: "1037" },
		{ id: "2001", name: "Chemical spill", recordCountSubtree: 0, typeId: "1038" },
	],
	hazards: [
		{ id: "h1", name: "Locust", code: "BI0001", recordCountSubtree: 4, clusterId: "1046" },
		{ id: "h2", name: "Rust", code: "BI0002", recordCountSubtree: 0, clusterId: "1052" },
	],
} as unknown as HazardTree;
const ids = (t: HazardTree) => [t.types.map((x) => x.id), t.clusters.map((x) => x.id), t.hazards.map((x) => x.id)];

describe("hazard choices with records only", () => {
	it("hides types, clusters and hazards with no record in scope", () => {
		const r = hazardTreeWithRecords(TREE, undefined);
		expect(ids(r.tree)).toEqual([["1037"], ["1046"], ["h1"]]);
		expect(r.hidden).toBe(5);
	});

	it("keeps the selected option at 0, with its type", () => {
		expect(ids(hazardTreeWithRecords(TREE, { typeId: "1038" }).tree)[0]).toEqual(["1037", "1038"]);
		const byCluster = hazardTreeWithRecords(TREE, { clusterId: "2001" }).tree;
		expect(ids(byCluster)[0]).toEqual(["1037", "1038"]);
		expect(ids(byCluster)[1]).toEqual(["1046", "2001"]);
		const byHazard = hazardTreeWithRecords(TREE, { hazardId: "h2" }).tree;
		expect(ids(byHazard)).toEqual([["1037"], ["1046", "1052"], ["h1", "h2"]]);
	});

	it("leaves nothing to offer when every node is empty (the page's existing note then applies)", () => {
		const empty = { ...TREE, types: TREE.types.map((t) => ({ ...t, recordCountSubtree: 0 })), clusters: [], hazards: [] } as HazardTree;
		const r = hazardTreeWithRecords(empty, undefined);
		expect(r.tree.types).toEqual([]);
		expect(r.hidden).toBe(3);
		// The page shows the hazard selects only when the filters are ready, and the
		// existing "being prepared" / "No hazards recorded" note otherwise.
		const route = readFileSync("app/routes/$lang+/analytics+/_index.tsx", "utf8");
		expect(route).toContain("hazardFiltersReady ? offered.tree : null");
		expect(route).toContain("Hazard types with no records in scope are not listed.");
	});

	it("the rail offers the same types: no button for a hazard with no records", () => {
		const html = renderToString(
			<HazardRail ctx={ctx} tree={hazardTreeWithRecords(TREE, undefined).tree} selected={null} onChange={() => {}} showCounts />,
		);
		expect(html).toContain("Biological");
		expect(html).not.toContain("Chemical");
		expect(html).not.toContain("Extra");
		expect(html.match(/type="radio"/g)).toHaveLength(2);
	});
});
