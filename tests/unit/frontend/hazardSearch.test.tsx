import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { GeoFilterBar } from "~/frontend/geoportal/GeoFilterBar";
import { hazardSearchOptions } from "~/frontend/geoportal/filterBarState";
import { DEFAULT_QUERY } from "~/utils/deltaQuery";

// Release 20 (Alex, 4 Dec 2026): pick a specific hazard directly; its
// cluster and type are filled in, as on data entry.
const tree = {
	types: [
		{ id: "T1", name: "Meteorological and Hydrological", recordCountSubtree: 90 },
		{ id: "T2", name: "Biological", recordCountSubtree: 5 },
	],
	clusters: [
		{ id: "C1", typeId: "T1", name: "Flood", recordCountSubtree: 70 },
		{ id: "C2", typeId: "T1", name: "Wind", recordCountSubtree: 20 },
		{ id: "C3", typeId: "T2", name: "Infectious diseases", recordCountSubtree: 5 },
	],
	hazards: [
		{ id: "H1", clusterId: "C1", code: "MH0603", name: "Flash flood", recordCountSubtree: 50 },
		{ id: "H2", clusterId: "C1", code: "MH0604", name: "Ponding", recordCountSubtree: 20 },
		{ id: "H3", clusterId: "C2", code: "MH0306", name: "Tropical cyclone", recordCountSubtree: 20 },
		{ id: "H4", clusterId: "C3", code: "BI0110", name: "Dengue", recordCountSubtree: 5 },
	],
};

describe("hazardSearchOptions", () => {
	it("offers every hazard when nothing is typed or chosen", () => {
		expect(hazardSearchOptions(tree, "").map((o) => o.id)).toEqual(["H1", "H2", "H3", "H4"]);
	});

	it("finds by hazard name, ignoring case and accents", () => {
		expect(hazardSearchOptions(tree, "DÉNGUE").map((o) => o.id)).toEqual(["H4"]);
		expect(hazardSearchOptions(tree, "cyclone").map((o) => o.id)).toEqual(["H3"]);
	});

	it('"flood" finds every hazard in the Flood cluster, even without the word', () => {
		expect(hazardSearchOptions(tree, "flood").map((o) => o.id)).toEqual(["H1", "H2"]);
	});

	it("finds by code", () => {
		expect(hazardSearchOptions(tree, "mh0306").map((o) => o.id)).toEqual(["H3"]);
	});

	it("carries the cluster and type it belongs to", () => {
		expect(hazardSearchOptions(tree, "dengue")[0]).toMatchObject({
			clusterId: "C3",
			clusterName: "Infectious diseases",
			typeId: "T2",
			typeName: "Biological",
			count: 5,
		});
	});

	it("a chosen type or cluster narrows the list", () => {
		expect(hazardSearchOptions(tree, "", { typeId: "T2" }).map((o) => o.id)).toEqual(["H4"]);
		expect(hazardSearchOptions(tree, "", { clusterId: "C2" }).map((o) => o.id)).toEqual(["H3"]);
		expect(hazardSearchOptions(tree, "flood", { typeId: "T2" })).toEqual([]);
	});

	it("returns nothing without a tree", () => {
		expect(hazardSearchOptions(null, "flood")).toEqual([]);
	});
});

const bar = (hazard: Record<string, string> | undefined, layout?: "row") =>
	renderToString(
		<GeoFilterBar
			layout={layout}
			query={{ ...DEFAULT_QUERY, where: { ...DEFAULT_QUERY.where, ...(hazard && { hazard }) } }}
			level={1}
			levels={[1]}
			canReview={false}
			onChange={() => {}}
			hazardTree={tree}
			years={{ min: 2000, max: 2024 }}
			thisYear={2026}
		/>,
	);

describe("Hazard field on Analysis (row) and the Geoportal (groups)", () => {
	for (const layout of ["row", undefined] as const) {
		const name = layout ?? "groups";
		it(`${name}: the Hazard search is open before any type is chosen`, () => {
			const html = bar(undefined, layout);
			const input = html.match(/<input[^>]*placeholder="Search, e.g. flood"[^>]*>/);
			expect(input).not.toBeNull();
			expect(input![0]).not.toMatch(/disabled/);
		});

		it(`${name}: a picked hazard shows its name and fills in its cluster and type`, () => {
			const html = bar({ hazardId: "H4" }, layout);
			expect(html).toMatch(/<input[^>]*value="Dengue"/);
			expect(html).toContain("Infectious diseases (5)");
			expect(html).toContain("Biological (5)");
		});
	}
});
