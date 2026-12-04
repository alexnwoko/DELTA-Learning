// Record page "By location" table (PD-DEC-173): rows per footprint place,
// "Location not specified" only when it holds figures, and a record total
// that equals the summary row.
import { describe, expect, it } from "vitest";
import {
	SUMMARY_EFFECTS,
	buildLocationSummary,
} from "~/frontend/human_effects/locationSummary";

const footprint = [
	{ divisionId: "d-st-thomas", name: "St. Thomas" },
	{ divisionId: "d-trinityville", name: "Trinityville" },
];

function presence(division_id: string | null, v: Record<string, number | null>) {
	const row: Record<string, unknown> = { record_id: "r1", division_id };
	for (const { stem } of SUMMARY_EFFECTS) {
		row[stem] = v[stem] === undefined ? null : true;
		row[stem + "_total"] = v[stem] ?? null;
	}
	return row;
}

describe("buildLocationSummary", () => {
	it("sum of locations plus not specified equals the record total", () => {
		const rows = [
			presence("d-st-thomas", { deaths: 3, injured: 10, displaced: 40 }),
			presence("d-trinityville", { deaths: 2, injured: 5, displaced: 60 }),
			presence(null, { deaths: 1, displaced: 20 }),
		];
		// Record-level row as syncRecordLevel keeps it: the sum of the locations.
		const record = presence(null, { deaths: 6, injured: 15, displaced: 120 });
		const s = buildLocationSummary(footprint, rows, record);

		expect(s.rows.map((r) => r.name)).toEqual(["St. Thomas", "Trinityville", null]);
		for (const { key } of SUMMARY_EFFECTS) {
			const nums = s.rows
				.map((r) => r.cells[key])
				.filter((c): c is number => typeof c === "number");
			const t = s.total[key];
			if (typeof t === "number") expect(nums.reduce((a, b) => a + b, 0)).toBe(t);
			else expect(nums).toEqual([]);
		}
		expect(s.total).toEqual({
			deaths: 6,
			injured: 15,
			missing: null,
			directlyAffected: null,
			displaced: 120,
		});
	});

	it("legacy record with no location rows shows one not-specified row equal to the total", () => {
		const record = presence(null, { deaths: 4, affected_direct: 200 });
		const s = buildLocationSummary(footprint, [], record);
		expect(s.rows).toHaveLength(1);
		expect(s.rows[0].divisionId).toBeNull();
		expect(s.rows[0].name).toBeNull();
		expect(s.rows[0].cells).toEqual(s.total);
		expect(s.total.deaths).toBe(4);
		expect(s.total.directlyAffected).toBe(200);
	});

	it("legacy record with no figures shows no rows", () => {
		expect(buildLocationSummary(footprint, [], null).rows).toEqual([]);
	});

	it("not reported is null, never 0; Yes without a figure only on the record total", () => {
		const rows = [presence("d-st-thomas", { deaths: null })];
		const s = buildLocationSummary(footprint, rows, presence(null, { deaths: null }));
		expect(s.total.deaths).toBe(true);
		expect(s.rows[0].cells.deaths).toBeNull();
		expect(s.rows[0].cells.injured).toBeNull();
		expect(s.rows[1].cells.deaths).toBeNull();
		// No not-specified row when it holds nothing.
		expect(s.rows).toHaveLength(2);
	});

	it("figures on a place removed from the footprint count as not specified", () => {
		const rows = [
			presence("d-st-thomas", { deaths: 3 }),
			presence("d-removed", { deaths: 2 }),
			presence(null, { deaths: 1 }),
		];
		const s = buildLocationSummary(footprint, rows, presence(null, { deaths: 6 }));
		const unspec = s.rows.find((r) => r.divisionId === null);
		expect(unspec?.cells.deaths).toBe(3);
	});

	it("rehearsal F1: a record-level Yes with no figure does not show on the not-specified row", () => {
		const rows = [
			presence("d-st-thomas", { deaths: 13, injured: 11 }),
			// Not-specified presence row: deaths by hand, injured flagged Yes, no figure.
			presence(null, { deaths: 30, injured: null }),
		];
		const s = buildLocationSummary(
			footprint,
			rows,
			presence(null, { deaths: 43, injured: 11 }),
		);
		const unspec = s.rows.find((r) => r.divisionId === null);
		expect(unspec?.cells.deaths).toBe(30);
		expect(unspec?.cells.injured).toBeNull();
		expect(s.total.injured).toBe(11);
	});

	it("legacy record with only Yes flags shows no not-specified row", () => {
		const s = buildLocationSummary(footprint, [], presence(null, { deaths: null }));
		expect(s.rows).toEqual([]);
		expect(s.total.deaths).toBe(true);
	});
});
