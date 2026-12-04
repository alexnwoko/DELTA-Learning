// Human effects by location: the simple grid (PD-DEC-168 to 172).
//
// One grid per effect and location. Rows are the age bands; column groups:
//   Sex (m, f, o)                 -> counts the people; makes the total
//   With disability (m, f)        -> breakdown of the same people
//   Below national poverty line   -> breakdown (Yes = below, No = above)
//   Below global poverty line     -> breakdown (Yes = below, No = above)
// Breakdowns are never added to the total.
//
// Stored as human_dsg rows on the location (division_id; null = location not
// specified), one pattern per column group:
//   sex+age, sex+age+disability, age+national_poverty_line,
//   age+global_poverty_line,
// plus one all-dimensions-null row holding the location total. Analysis reads
// one pattern per record (PD-DEC-128), so every location writes the same
// patterns; the all-null rows add up across locations to the record total.
//
// "Age not known" is not a row for Monday: a sex-only row would be a
// different pattern and break the count. People of unknown age go in through
// the total entered by hand (PMO, 4 Dec 2026).

export const AGES = ["0-14", "15-64", "65+"] as const;
export type Age = (typeof AGES)[number];
export const SEXES = ["m", "f", "o"] as const;
export type Sex = (typeof SEXES)[number];
export const DISAB_SEXES = ["m", "f"] as const;
export const POVERTY = ["below", "above"] as const;
export type Poverty = (typeof POVERTY)[number];

export const WITH_DISABILITY = "with_disability_unspecified";

/** Cells are keyed "<col>|<age>", for example "m|15-64" or "below|0-14". */
export type Cells = Record<string, number>;

export interface LocationGrid {
	sexAge: Cells;
	disab: Cells;
	natPov: Cells;
	globPov: Cells;
	/** Total typed by hand; null means add up the Sex columns. */
	manualTotal: number | null;
}

export interface DsgRow {
	sex: Sex | null;
	age: Age | null;
	disability: string | null;
	globalPovertyLine: Poverty | null;
	nationalPovertyLine: Poverty | null;
	value: number;
}

export function emptyGrid(): LocationGrid {
	return { sexAge: {}, disab: {}, natPov: {}, globPov: {}, manualTotal: null };
}

function cellsSum(c: Cells): number | null {
	let s = 0;
	let any = false;
	for (const v of Object.values(c)) {
		if (typeof v === "number" && isFinite(v)) {
			s += v;
			any = true;
		}
	}
	return any ? s : null;
}

/** Sum of the Sex columns, or null when none is filled. */
export function sexSum(g: LocationGrid): number | null {
	return cellsSum(g.sexAge);
}

/** The location total: typed by hand, else the Sex columns; null = not reported. */
export function gridTotal(g: LocationGrid): number | null {
	if (g.manualTotal != null) return g.manualTotal;
	return sexSum(g);
}

export function gridHasValues(g: LocationGrid): boolean {
	return (
		g.manualTotal != null ||
		[g.sexAge, g.disab, g.natPov, g.globPov].some((c) => cellsSum(c) != null)
	);
}

export type GridError =
	| { code: "negative"; cell: string }
	| { code: "not_integer"; cell: string }
	| { code: "manual_below_sex"; manual: number; sex: number };

/** Errors block Save. Breakdown over-counts are warnings only (see warnings). */
export function validateGrid(g: LocationGrid): GridError[] {
	const errs: GridError[] = [];
	const groups: [string, Cells][] = [
		["sex", g.sexAge],
		["disability", g.disab],
		["national", g.natPov],
		["global", g.globPov],
	];
	for (const [name, c] of groups) {
		for (const [k, v] of Object.entries(c)) {
			if (v < 0) errs.push({ code: "negative", cell: name + "|" + k });
			else if (!Number.isInteger(v))
				errs.push({ code: "not_integer", cell: name + "|" + k });
		}
	}
	if (g.manualTotal != null) {
		if (g.manualTotal < 0 || !Number.isInteger(g.manualTotal)) {
			errs.push({ code: "negative", cell: "manualTotal" });
		}
		const s = sexSum(g);
		if (s != null && g.manualTotal < s) {
			errs.push({ code: "manual_below_sex", manual: g.manualTotal, sex: s });
		}
	}
	return errs;
}

export interface GridWarning {
	group: "disability" | "national" | "global";
	age: Age;
	sum: number;
	sexTotal: number | null;
}

/** A breakdown group adding up to more people than that age band's Sex total. */
export function warnings(g: LocationGrid): GridWarning[] {
	const res: GridWarning[] = [];
	for (const age of AGES) {
		let sexTotal: number | null = null;
		for (const s of SEXES) {
			const v = g.sexAge[s + "|" + age];
			if (v != null) sexTotal = (sexTotal ?? 0) + v;
		}
		const groups: [GridWarning["group"], Cells, readonly string[]][] = [
			["disability", g.disab, DISAB_SEXES],
			["national", g.natPov, POVERTY],
			["global", g.globPov, POVERTY],
		];
		for (const [group, cells, cols] of groups) {
			let sum: number | null = null;
			for (const c of cols) {
				const v = cells[c + "|" + age];
				if (v != null) sum = (sum ?? 0) + v;
			}
			if (sum != null && (sexTotal == null || sum > sexTotal)) {
				res.push({ group, age, sum, sexTotal });
			}
		}
	}
	return res;
}

const blankRow = (): Omit<DsgRow, "value"> => ({
	sex: null,
	age: null,
	disability: null,
	globalPovertyLine: null,
	nationalPovertyLine: null,
});

/** The detail rows to store, one per filled cell (blank cells are not stored). */
export function gridToRows(g: LocationGrid): DsgRow[] {
	const rows: DsgRow[] = [];
	for (const age of AGES) {
		for (const sex of SEXES) {
			const v = g.sexAge[sex + "|" + age];
			if (v != null) rows.push({ ...blankRow(), sex, age, value: v });
		}
		for (const sex of DISAB_SEXES) {
			const v = g.disab[sex + "|" + age];
			if (v != null)
				rows.push({
					...blankRow(),
					sex,
					age,
					disability: WITH_DISABILITY,
					value: v,
				});
		}
		for (const p of POVERTY) {
			const v = g.natPov[p + "|" + age];
			if (v != null)
				rows.push({ ...blankRow(), age, nationalPovertyLine: p, value: v });
		}
		for (const p of POVERTY) {
			const v = g.globPov[p + "|" + age];
			if (v != null)
				rows.push({ ...blankRow(), age, globalPovertyLine: p, value: v });
		}
	}
	return rows;
}

/** Which grid cell a stored row belongs to, or null if the grid has no cell for it. */
export function rowCell(
	r: Omit<DsgRow, "value">,
): { group: keyof Omit<LocationGrid, "manualTotal">; key: string } | null {
	const isAge = r.age != null && (AGES as readonly string[]).includes(r.age);
	if (!isAge) return null;
	if (
		r.sex &&
		r.disability == null &&
		r.globalPovertyLine == null &&
		r.nationalPovertyLine == null
	) {
		return { group: "sexAge", key: r.sex + "|" + r.age };
	}
	if (
		(r.sex === "m" || r.sex === "f") &&
		r.disability === WITH_DISABILITY &&
		r.globalPovertyLine == null &&
		r.nationalPovertyLine == null
	) {
		return { group: "disab", key: r.sex + "|" + r.age };
	}
	if (
		r.sex == null &&
		r.disability == null &&
		r.nationalPovertyLine &&
		r.globalPovertyLine == null
	) {
		return { group: "natPov", key: r.nationalPovertyLine + "|" + r.age };
	}
	if (
		r.sex == null &&
		r.disability == null &&
		r.globalPovertyLine &&
		r.nationalPovertyLine == null
	) {
		return { group: "globPov", key: r.globalPovertyLine + "|" + r.age };
	}
	return null;
}

export function isTotalRow(r: Omit<DsgRow, "value">): boolean {
	return (
		r.sex == null &&
		r.age == null &&
		r.disability == null &&
		r.globalPovertyLine == null &&
		r.nationalPovertyLine == null
	);
}

/**
 * Builds the grid from stored rows. Rows the grid has no cell for (earlier
 * entries with other splits, detailed disability types) are counted in
 * `kept`; saving the grid leaves them as they are.
 */
export function rowsToGrid(rows: DsgRow[]): { grid: LocationGrid; kept: number } {
	const grid = emptyGrid();
	let kept = 0;
	let total: number | null = null;
	for (const r of rows) {
		if (isTotalRow(r)) {
			total = (total ?? 0) + r.value;
			continue;
		}
		const c = rowCell(r);
		if (!c) {
			kept++;
			continue;
		}
		grid[c.group][c.key] = (grid[c.group][c.key] ?? 0) + r.value;
	}
	const s = sexSum(grid);
	// A stored total that differs from the Sex columns was typed by hand.
	if (total != null && total !== s) grid.manualTotal = total;
	return { grid, kept };
}

export type Presence = boolean | null;

/**
 * Presence for one location after a save: values make it Yes; an explicit No
 * stays only while there are no values; otherwise what the user chose.
 */
export function locationPresence(chosen: Presence, g: LocationGrid): Presence {
	if (gridTotal(g) != null || gridHasValues(g)) return true;
	return chosen;
}

/** Record-level presence from the locations: any Yes, else any No, else not specified. */
export function mergePresence(list: Presence[]): Presence {
	if (list.some((p) => p === true)) return true;
	if (list.some((p) => p === false)) return false;
	return null;
}

/** Record total = sum of location totals; null when no location reports one. */
export function sumTotals(list: (number | null | undefined)[]): number | null {
	let s = 0;
	let any = false;
	for (const v of list) {
		if (typeof v === "number") {
			s += v;
			any = true;
		}
	}
	return any ? s : null;
}
