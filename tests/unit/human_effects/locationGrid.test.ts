import { describe, it, expect } from "vitest";
import {
	emptyGrid,
	gridToRows,
	gridTotal,
	rowsToGrid,
	validateGrid,
	warnings,
	locationPresence,
	mergePresence,
	sumTotals,
	rowCell,
	isTotalRow,
	WITH_DISABILITY,
	LocationGrid,
	DsgRow,
} from "~/frontend/human_effects/locationGrid";

// Human effects by location, grid rules (PD-DEC-168 to 172).

function sample(): LocationGrid {
	const g = emptyGrid();
	g.sexAge = { "m|15-64": 3, "f|15-64": 2, "f|65+": 1 };
	g.disab = { "f|65+": 1 };
	g.natPov = { "below|15-64": 4, "above|15-64": 1 };
	g.globPov = { "below|15-64": 2 };
	return g;
}

const pattern = (r: DsgRow) =>
	[
		r.sex && "sex",
		r.age && "age",
		r.disability && "disability",
		r.globalPovertyLine && "global_poverty_line",
		r.nationalPovertyLine && "national_poverty_line",
	]
		.filter(Boolean)
		.join(",");

describe("location grid: totals", () => {
	it("adds up the Sex columns only; breakdowns are never added", () => {
		expect(gridTotal(sample())).toBe(6);
	});

	it("uses the total typed by hand when given", () => {
		const g = sample();
		g.manualTotal = 9;
		expect(gridTotal(g)).toBe(9);
	});

	it("is null (not reported) when nothing is entered, never 0", () => {
		expect(gridTotal(emptyGrid())).toBeNull();
	});

	it("keeps a stored 0 as confirmed none", () => {
		const g = emptyGrid();
		g.sexAge = { "m|0-14": 0 };
		expect(gridTotal(g)).toBe(0);
	});

	it("blocks a hand total below the Sex columns", () => {
		const g = sample();
		g.manualTotal = 5;
		expect(validateGrid(g)).toEqual([
			{ code: "manual_below_sex", manual: 5, sex: 6 },
		]);
	});

	it("blocks negative and decimal cells", () => {
		const g = emptyGrid();
		g.sexAge = { "m|0-14": -1, "f|0-14": 1.5 };
		expect(validateGrid(g).map((e) => e.code)).toEqual([
			"negative",
			"not_integer",
		]);
	});
});

describe("location grid: breakdown warnings (Save still allowed)", () => {
	it("warns when a breakdown adds up to more than the Sex total for the age band", () => {
		const g = sample();
		g.disab = { "m|15-64": 4, "f|15-64": 3 };
		expect(warnings(g)).toEqual([
			{ group: "disability", age: "15-64", sum: 7, sexTotal: 5 },
		]);
		expect(validateGrid(g)).toEqual([]);
	});

	it("warns when a breakdown has no Sex figure for that band", () => {
		const g = emptyGrid();
		g.natPov = { "below|0-14": 2 };
		expect(warnings(g)).toEqual([
			{ group: "national", age: "0-14", sum: 2, sexTotal: null },
		]);
	});
});

describe("location grid: stored rows", () => {
	it("writes one row per filled cell with the four fixed patterns", () => {
		const rows = gridToRows(sample());
		expect(rows).toHaveLength(7);
		expect(new Set(rows.map(pattern))).toEqual(
			new Set([
				"sex,age",
				"sex,age,disability",
				"age,national_poverty_line",
				"age,global_poverty_line",
			]),
		);
		const dis = rows.find((r) => r.disability)!;
		expect(dis.disability).toBe(WITH_DISABILITY);
		expect(rows.find((r) => r.nationalPovertyLine === "below")!.value).toBe(4);
	});

	// PMO rule 1: the dashboard picks one pattern per record across all
	// locations, so every location must write the same patterns.
	it("writes the same patterns in every location for the same filled columns", () => {
		const a = sample();
		const b = emptyGrid();
		b.sexAge = { "m|0-14": 7 };
		b.disab = { "m|0-14": 1 };
		b.natPov = { "above|0-14": 7 };
		b.globPov = { "above|0-14": 7 };
		const pa = new Set(gridToRows(a).map(pattern));
		const pb = new Set(gridToRows(b).map(pattern));
		expect(pb).toEqual(pa);
		// Never a sex-only or age-only pattern, which would win the
		// fewest-dimensions choice and drop the others.
		for (const p of [...pa, ...pb]) {
			expect(p.split(",").length).toBeGreaterThanOrEqual(2);
		}
	});

	// PMO rule 2: at most one all-dimensions-null row per location; the grid's
	// detail rows are never all-null.
	it("never writes an all-null detail row; the total row is separate", () => {
		for (const r of gridToRows(sample())) expect(isTotalRow(r)).toBe(false);
	});

	it("reads back what it wrote", () => {
		const g = sample();
		const rows = gridToRows(g);
		rows.push({
			sex: null,
			age: null,
			disability: null,
			globalPovertyLine: null,
			nationalPovertyLine: null,
			value: gridTotal(g)!,
		});
		const back = rowsToGrid(rows);
		expect(back.kept).toBe(0);
		expect(back.grid).toEqual(g);
	});

	it("reads a hand total that differs from the Sex columns", () => {
		const g = sample();
		const rows = gridToRows(g);
		rows.push({
			sex: null,
			age: null,
			disability: null,
			globalPovertyLine: null,
			nationalPovertyLine: null,
			value: 10,
		});
		expect(rowsToGrid(rows).grid.manualTotal).toBe(10);
	});

	it("keeps earlier rows it has no cell for (detailed disability, sex only)", () => {
		const legacy: DsgRow[] = [
			{ sex: "m", age: null, disability: null, globalPovertyLine: null, nationalPovertyLine: null, value: 3 },
			{ sex: "f", age: "0-14", disability: "psychosocial", globalPovertyLine: null, nationalPovertyLine: null, value: 1 },
		];
		expect(rowCell(legacy[0])).toBeNull();
		expect(rowCell(legacy[1])).toBeNull();
		expect(rowsToGrid(legacy).kept).toBe(2);
	});
});

describe("location grid: presence and record total", () => {
	it("figures make a location Yes; otherwise the stored choice stays", () => {
		expect(locationPresence(false, sample())).toBe(true);
		expect(locationPresence(false, emptyGrid())).toBe(false);
		expect(locationPresence(null, emptyGrid())).toBeNull();
	});

	it("record presence: any Yes, else any No, else not specified", () => {
		expect(mergePresence([null, false, true])).toBe(true);
		expect(mergePresence([null, false])).toBe(false);
		expect(mergePresence([null, null])).toBeNull();
	});

	// The record total equals the sum of the locations plus not specified, so
	// the located figures are never more than the record total (PMO read side).
	it("record total is the sum of the location totals, and located <= record", () => {
		const locTotals = [6, 9, null];
		const notSpecified = 2;
		const record = sumTotals([...locTotals, notSpecified])!;
		expect(record).toBe(17);
		expect(sumTotals(locTotals)!).toBeLessThanOrEqual(record);
		expect(sumTotals([null, undefined])).toBeNull();
	});
});
