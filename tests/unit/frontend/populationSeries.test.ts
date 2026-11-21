import { describe, expect, it } from "vitest";
import { pickPopulationSeries, type PopulationSeriesRow } from "~/utils/dashboard/estimatedDisaggregation";

// PD-DEC-128, D46 b: the sex and age split uses the account's own national
// population series whatever its source, named in the footnote and CSV.
const WPP = { source: "UN DESA World Population Prospects 2024", release: "WPP 2024" };
const rowsOf = (source: string, release: string, n: number): PopulationSeriesRow[] =>
	Array.from({ length: n }, (_, i) => ({ source, release, licence: null, year: 2000 + i, code: "POP_F_00_04", value: 10 }));

describe("the population series the sex and age split uses", () => {
	it("takes a training or national series when WPP 2024 is not held", () => {
		const pick = pickPopulationSeries(rowsOf("FICTIONAL DisasterLand population (training only)", "FICTIONAL v1", 3), WPP);
		expect(pick?.source).toBe("FICTIONAL DisasterLand population (training only)");
		expect(pick?.rows).toHaveLength(3);
	});

	it("prefers WPP 2024 when it is held beside another series, even a longer one", () => {
		const pick = pickPopulationSeries([...rowsOf("National census office", "2021", 9), ...rowsOf(WPP.source, WPP.release, 4)], WPP);
		expect([pick?.source, pick?.release, pick?.rows.length]).toEqual([WPP.source, WPP.release, 4]);
	});

	it("otherwise takes the release with the most rows, and never mixes two releases", () => {
		const pick = pickPopulationSeries([...rowsOf("A", "v1", 2), ...rowsOf("B", "v1", 5)], WPP);
		expect(pick?.source).toBe("B");
		expect(new Set(pick?.rows.map((r) => r.source))).toEqual(new Set(["B"]));
	});

	it("gives nothing when no series is held", () => {
		expect(pickPopulationSeries([], WPP)).toBeNull();
	});
});
