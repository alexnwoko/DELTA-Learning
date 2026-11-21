// Payload type for the estimated sex and age split of people affected (Alex,
// 2026-10-19; DELTA_Estimated_Disaggregation_and_Hazard_Seasonality.md).
// No disaster record carries a sex or age split, so the country's population
// structure (UN DESA WPP 2024, held in ref.value) is applied to the reported
// number of people affected. The result is an estimate: it has its own cell
// type, never a PanelCell, so it cannot be summed with or shown as reported
// data, and it travels with its footnote.

import type { PanelMeta } from "~/utils/dashboard/impactPanels";
import type { DisaggregationModelId } from "~/utils/disaggregationModels";

/** The measures an estimate is made for; every other measure is refused. */
export const ESTIMABLE_MEASURES = [
	"affected_direct",
	"affected_indirect",
] as const;
export type EstimableMeasure = (typeof ESTIMABLE_MEASURES)[number];

/** An estimated figure. Never "reported". */
export interface EstimatedCell {
	value: number | null;
	/** "suppressed" when the estimate would mislead or has no basis. */
	state: "estimated" | "suppressed";
}

export interface EstimatedDisaggregation {
	/** The reported people the structure is applied to. */
	measure: EstimableMeasure;
	/** Set when the query asks for a measure that is refused, with the reason. */
	refused: { measure: string; reason: string } | null;
	/** Reported total the estimate splits (records in scope, after exclusions). */
	baseTotal: number | null;
	recordsUsed: number;
	/** Broad bands: 0-14, 15-64, 65+, by sex. */
	bands: {
		band: "0-14" | "15-64" | "65+";
		female: EstimatedCell;
		male: EstimatedCell;
	}[];
	/**
	 * The estimate in each named model (DELTA, SFM, UN, life-stage), by sex.
	 * A band marked split takes an even share of a five-year group it only
	 * partly covers (18 in 15-19).
	 */
	byModel: {
		id: DisaggregationModelId;
		name: string;
		source: string;
		bands: {
			key: string;
			label: string;
			split: boolean;
			female: EstimatedCell;
			male: EstimatedCell;
		}[];
	}[];
	/** The model a view shows first: DELTA disaggregation. */
	defaultModel: DisaggregationModelId;
	/** Five-year groups (21), kept for the detail table and export only. */
	groups: { group: string; female: EstimatedCell; male: EstimatedCell }[];
	female: EstimatedCell;
	male: EstimatedCell;
	/** Records left out, by reason; counted, never hidden. */
	excluded: {
		biological: number;
		underReview: number;
		noYear: number;
		before1950: number;
		noReference: number;
	};
	reference: { source: string; release: string; licence: string };
	/** Small-print footnote that must travel with every view and export. */
	footnote: string;
	/** True: an estimate from a national structure is never a basis for targeting. */
	notForTargeting: true;
	meta: PanelMeta;
}

/** One national population release held for the account, with its rows. */
export interface PopulationSeriesRow {
	source: string;
	release: string;
	licence: string | null;
	year: number;
	code: string;
	value: number;
}

/**
 * The national population series the sex and age split uses (PD-DEC-128,
 * D46 b): the account's own series whatever its source, so a training or
 * national series works as well as UN DESA WPP 2024. When several releases
 * are held, the preferred one (WPP 2024) wins, then the release with the
 * most rows, then the later release name. The chosen source is named in the
 * footnote and the CSV.
 */
export function pickPopulationSeries(
	rows: readonly PopulationSeriesRow[],
	preferred: { source: string; release: string },
): { source: string; release: string; licence: string; rows: PopulationSeriesRow[] } | null {
	const byRelease = new Map<string, PopulationSeriesRow[]>();
	for (const r of rows) {
		const k = `${r.source}\u0000${r.release}`;
		const list = byRelease.get(k) ?? [];
		list.push(r);
		byRelease.set(k, list);
	}
	if (byRelease.size === 0) return null;
	const ranked = [...byRelease.values()].sort((a, b) => {
		const pa = a[0].source === preferred.source && a[0].release === preferred.release ? 1 : 0;
		const pb = b[0].source === preferred.source && b[0].release === preferred.release ? 1 : 0;
		return pb - pa || b.length - a.length || b[0].release.localeCompare(a[0].release);
	});
	const best = ranked[0];
	return { source: best[0].source, release: best[0].release, licence: best[0].licence ?? "", rows: best };
}
