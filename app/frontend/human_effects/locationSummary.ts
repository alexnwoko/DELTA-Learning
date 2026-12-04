// Human effects by location on the record page (PD-DEC-173): one row per
// footprint place, "Location not specified" when it holds figures, and the
// record total. Pure so it can be unit tested; the loader is
// loadLocationSummary in ~/backend.server/models/human_effects/by_location.ts.
//
// Cell rule: a figure shows as the figure; anything else shows "-" (never 0,
// TR-076). "Yes" (reported, no figure) shows only on the Record total row,
// the same as the record page summary row; a place or not-specified row with
// no figure shows "-", as on the entry page (rehearsal finding F1).

import { mergePresence, sumTotals } from "./locationGrid";

export const SUMMARY_EFFECTS = [
	{ key: "deaths", stem: "deaths" },
	{ key: "injured", stem: "injured" },
	{ key: "missing", stem: "missing" },
	{ key: "directlyAffected", stem: "affected_direct" },
	{ key: "displaced", stem: "displaced" },
] as const;

export type SummaryEffectKey = (typeof SUMMARY_EFFECTS)[number]["key"];

/** A figure, true for "reported, no figure", or null for nothing to show. */
export type SummaryCell = number | true | null;

export interface SummaryRow {
	/** null for "Location not specified" */
	divisionId: string | null;
	name: string | null;
	cells: Record<SummaryEffectKey, SummaryCell>;
}

export interface LocationSummary {
	rows: SummaryRow[];
	total: Record<SummaryEffectKey, SummaryCell>;
}

type PresenceRow = Record<string, any>;

const toNum = (v: unknown): number | null =>
	v == null || v === "" ? null : isNaN(Number(v)) ? null : Number(v);

function cellOf(present: unknown, total: unknown): SummaryCell {
	const n = toNum(total);
	if (present !== true) return null;
	return n === null ? true : n;
}

function cellsOf(
	row: PresenceRow | null | undefined,
	figuresOnly = false,
): Record<SummaryEffectKey, SummaryCell> {
	const out = {} as Record<SummaryEffectKey, SummaryCell>;
	for (const e of SUMMARY_EFFECTS) {
		const c = row ? cellOf(row[e.stem], row[e.stem + "_total"]) : null;
		out[e.key] = figuresOnly && c === true ? null : c;
	}
	return out;
}

function mergeRows(rows: PresenceRow[]): PresenceRow | null {
	if (!rows.length) return null;
	if (rows.length === 1) return rows[0];
	const out: PresenceRow = {};
	for (const e of SUMMARY_EFFECTS) {
		out[e.stem] = mergePresence(rows.map((r) => (r[e.stem] ?? null) as boolean | null));
		out[e.stem + "_total"] = sumTotals(rows.map((r) => toNum(r[e.stem + "_total"])));
	}
	return out;
}

const hasFigures = (cells: Record<SummaryEffectKey, SummaryCell>) =>
	Object.values(cells).some((c) => c !== null);

/**
 * @param footprint the record's footprint places, in footprint order
 * @param divisionRows human_category_presence_division rows of the record
 * @param recordRow the record's human_category_presence row (the record total)
 */
export function buildLocationSummary(
	footprint: { divisionId: string; name: string }[],
	divisionRows: PresenceRow[],
	recordRow: PresenceRow | null,
): LocationSummary {
	const total = cellsOf(recordRow);
	const rows: SummaryRow[] = [];

	if (!divisionRows.length) {
		// A record saved before figures by location: all of it is not specified.
		const cells = cellsOf(recordRow, true);
		if (hasFigures(cells)) {
			rows.push({ divisionId: null, name: null, cells });
		}
		return { rows, total };
	}

	const inFootprint = new Set(footprint.map((f) => f.divisionId));
	for (const f of footprint) {
		const r = divisionRows.find((x) => (x.division_id ?? null) === f.divisionId);
		rows.push({ divisionId: f.divisionId, name: f.name, cells: cellsOf(r, true) });
	}
	// Figures on a place no longer in the footprint count as not specified.
	const unspec = mergeRows(
		divisionRows.filter((x) => x.division_id == null || !inFootprint.has(String(x.division_id))),
	);
	const unspecCells = cellsOf(unspec, true);
	if (hasFigures(unspecCells)) {
		rows.push({ divisionId: null, name: null, cells: unspecCells });
	}
	return { rows, total };
}
