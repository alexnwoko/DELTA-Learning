// The selection object delta.query/1 (PD v1.0: one selection object for the
// Data, Analytics and Geoportal areas; TR-175, TR-182). The URL, permalinks,
// report exports and every analytics or geo response carry the same object.
// Field names follow the query contract of geoportal work package 1
// (work_query-contract.md section a), with `dimension` in place of `grain`.
// Pure module: no database access, safe for server and client code.

export const QUERY_CONTRACT = "delta.query/1" as const;

/**
 * The three DELTA dimensions. "disaster_impact" is the analysis name of the
 * dimension built on disaster records (Alex 2026-10-15); the data-entry
 * entity and its API keep the name "disaster record".
 */
export const QUERY_DIMENSIONS = [
	"hazardous_event",
	"disaster_event",
	"disaster_impact",
] as const;
export type QueryDimension = (typeof QUERY_DIMENSIONS)[number];

/** Approval basis (AB-01): published by default; provisional for reviewers. */
export const QUERY_BASES = ["published", "provisional"] as const;
export type QueryBasis = (typeof QUERY_BASES)[number];

export const HUMAN_EFFECTS = [
	"deaths",
	"injured",
	"missing",
	"affected_direct",
	"affected_indirect",
	"displaced",
] as const;
export type QueryHumanEffect = (typeof HUMAN_EFFECTS)[number];

/**
 * One measure per query (Geoportal proposal 2026-10-15). Monetary measures
 * parse, but every endpoint refuses them with MONETARY_CONVENTIONS_PENDING
 * until the money convention (D-04, memo 5b) is ruled.
 */
export const QUERY_MEASURES = [
	"records",
	...HUMAN_EFFECTS,
	"houses_destroyed",
	"houses_damaged",
	"evacuated",
	"relocated",
	"events",
	"records_per_event",
	"damages",
	"losses",
	"disruption",
	"total_damage_amount",
] as const;
export type QueryMeasure = (typeof QUERY_MEASURES)[number];

export const MONETARY_MEASURES: readonly QueryMeasure[] = [
	"damages",
	"losses",
	"disruption",
	"total_damage_amount",
];

export function isMonetaryMeasure(m: QueryMeasure): boolean {
	return MONETARY_MEASURES.includes(m);
}

/**
 * Attribution grade floor (TR-071). D is never a floor: grade D is excluded
 * from official reporting. A floor narrows attribution, not the record set,
 * and every response that applies it reports excluded_by_grade_floor beside
 * the figure (TR-072).
 */
export const ATT_GRADE_FLOORS = ["A", "B", "C"] as const;
export type AttGradeFloor = (typeof ATT_GRADE_FLOORS)[number];

/** Refusal codes the query parser can raise (PD-05 refusal table). */
export const QUERY_REFUSALS = {
	multiSeries: "MULTI_SERIES_CHOROPLETH",
	attD: "ATT_D_EXCLUDED_FROM_OFFICIAL",
	/** Monetary measures until the money convention (D-04, memo 5b) is ruled. */
	monetaryPending: "MONETARY_CONVENTIONS_PENDING",
	/** A valid measure the read model does not hold yet (Geoportal I-0). */
	measureNotAvailable: "MEASURE_NOT_AVAILABLE",
	/** A region and a division together: one place facet at a time (HTTP 422). */
	regionAndDivision: "REGION_AND_DIVISION",
} as const;

/** Admin levels a breakdown can be shown by: 1 provinces or states, 2 districts, 3 local areas. */
export const SHOW_BY_LEVELS = [1, 2, 3] as const;
export type ShowByLevel = (typeof SHOW_BY_LEVELS)[number];

/** The admin level a breakdown is computed at (1 when the query does not say). */
export function showByLevel(query: DeltaQuery): ShowByLevel {
	return query.showBy ?? 1;
}

export interface DeltaQuery {
	contract: typeof QUERY_CONTRACT;
	dimension: QueryDimension;
	/** One measure; absent means the view's default measure. */
	measure?: QueryMeasure;
	/** Attribution grade floor; absent means no floor. */
	minAttGrade?: AttGradeFloor;
	/**
	 * "Show by" (Alex, 2026-10-22): the admin level division breakdowns and
	 * maps are computed at. Absent means 1 (provinces or states).
	 */
	showBy?: ShowByLevel;
	scope: {
		basis: QueryBasis;
		/** ISO date the figures are read as of; absent means now. */
		asOf?: string;
	};
	where: {
		hazard?: { typeId?: string; clusterId?: string; hazardId?: string };
		/** A division and its descendants, within the tenant. */
		geo?: { divisionId: string };
		/**
		 * A region of the tenant: a grouping of its own divisions (Geoportal
		 * I-4, RG-1). Never together with geo; a record counts once in it.
		 */
		region?: { regionId: string };
		/** Inclusive ISO dates (YYYY, YYYY-MM or YYYY-MM-DD). */
		time?: { from?: string; to?: string };
		sectors?: string[];
		humanEffects?: QueryHumanEffect[];
		/** Restricts Disaster impact to one disaster event (embedded views). */
		disasterEventId?: string;
		/** Restricts to one hazardous event (embedded views). */
		hazardousEventId?: string;
	};
}

export const DEFAULT_QUERY: DeltaQuery = {
	contract: QUERY_CONTRACT,
	dimension: "disaster_impact",
	scope: { basis: "published" },
	where: {},
};

const UUID =
	/^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const PARTIAL_DATE = /^\d{4}(-\d{2}(-\d{2})?)?$/;

/**
 * HIP ids (hip_class, hip_cluster, hip_hazard and the record columns that
 * point at them) are numeric text, for example "1037"; the newer hazard
 * tables use UUIDs. Either form is a valid hazard id.
 */
const HIP_ID = /^\d{1,12}$/;

export function isHipId(v: unknown): v is string {
	return typeof v === "string" && (HIP_ID.test(v) || UUID.test(v));
}

export function isUuid(v: unknown): v is string {
	return typeof v === "string" && UUID.test(v);
}

function isPartialDate(v: unknown): v is string {
	return typeof v === "string" && PARTIAL_DATE.test(v) && periodStart(v) !== null;
}

/**
 * The first day of a YYYY, YYYY-MM or YYYY-MM-DD period, as YYYY-MM-DD; null
 * for anything that is not a real calendar date (month 13, 30 February). SQL
 * casts a full date only: "1900"::date is an error (PMO, 2026-11-21).
 */
export function periodStart(v: string | null | undefined): string | null {
	if (!v || !PARTIAL_DATE.test(v)) return null;
	const [y, m = "01", d = "01"] = v.split("-");
	const t = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
	if (t.getUTCFullYear() !== Number(y) || t.getUTCMonth() !== Number(m) - 1 || t.getUTCDate() !== Number(d)) return null;
	return `${y}-${m}-${d}`;
}

/** The last day of a YYYY, YYYY-MM or YYYY-MM-DD period, as YYYY-MM-DD; null when not a real date. */
export function periodEnd(v: string | null | undefined): string | null {
	const start = periodStart(v);
	if (!start || !v) return null;
	const parts = v.split("-");
	if (parts.length === 3) return start;
	const y = Number(parts[0]);
	if (parts.length === 1) return `${parts[0]}-12-31`;
	const last = new Date(Date.UTC(y, Number(parts[1]), 0)).getUTCDate();
	return `${parts[0]}-${parts[1]}-${String(last).padStart(2, "0")}`;
}

/** One rejected input, so the caller can report it in meta.notApplied. */
export interface QueryIssue {
	param: string;
	reason: string;
	/**
	 * Set when the request must be refused, not served with the input
	 * dropped (for example REGION_AND_DIVISION, HTTP 422).
	 */
	refusal?: (typeof QUERY_REFUSALS)[keyof typeof QUERY_REFUSALS];
}

export interface ParsedQuery {
	query: DeltaQuery;
	issues: QueryIssue[];
}

/** URL parameter names: short and readable, one per filter. */
const P = {
	dimension: "dim",
	grain: "grain",
	basis: "basis",
	asOf: "asOf",
	hazardType: "hipType",
	hazardCluster: "hipCluster",
	hazard: "hip",
	division: "division",
	region: "region",
	from: "from",
	to: "to",
	sector: "sector",
	effect: "effect",
	disasterEvent: "disasterEvent",
	measure: "measure",
	minAttGrade: "minAttGrade",
	showBy: "level",
	hazardousEvent: "hazardousEvent",
} as const;

/** The work package 1 contract used `grain`; its values map onto dimension. */
function dimensionFromGrain(grain: string): QueryDimension | null {
	if (grain === "disaster_record") return "disaster_impact";
	return (QUERY_DIMENSIONS as readonly string[]).includes(grain)
		? (grain as QueryDimension)
		: null;
}

/**
 * Reads delta.query/1 from URL search parameters. Unknown or malformed
 * values are not applied and never guessed; each one is returned in
 * `issues`, so the caller states it in meta.notApplied (TR-175) or refuses
 * the request. A dropped division filter widens the view, so it must never
 * pass unreported.
 */
export function parseDeltaQuery(params: URLSearchParams): ParsedQuery {
	const issues: QueryIssue[] = [];
	const query: DeltaQuery = {
		contract: QUERY_CONTRACT,
		dimension: DEFAULT_QUERY.dimension,
		scope: { basis: "published" },
		where: {},
	};

	const dim = params.get(P.dimension) ?? params.get(P.grain);
	if (dim !== null) {
		const d = dimensionFromGrain(dim);
		if (d) query.dimension = d;
		else
			issues.push({ param: P.dimension, reason: `unknown dimension "${dim}"` });
	}

	const measures = params.getAll(P.measure).filter((m) => m !== "");
	if (measures.length > 1) {
		issues.push({ param: P.measure, reason: QUERY_REFUSALS.multiSeries });
	} else if (measures.length === 1) {
		if ((QUERY_MEASURES as readonly string[]).includes(measures[0])) {
			query.measure = measures[0] as QueryMeasure;
		} else {
			issues.push({
				param: P.measure,
				reason: `unknown measure "${measures[0]}"`,
			});
		}
	}

	const floor = params.get(P.minAttGrade);
	if (floor !== null && floor !== "") {
		if ((ATT_GRADE_FLOORS as readonly string[]).includes(floor)) {
			query.minAttGrade = floor as AttGradeFloor;
		} else if (floor === "D") {
			issues.push({ param: P.minAttGrade, reason: QUERY_REFUSALS.attD });
		} else {
			issues.push({
				param: P.minAttGrade,
				reason: `unknown grade floor "${floor}"`,
			});
		}
	}

	const level = params.get(P.showBy);
	if (level !== null && level !== "" && level !== "1") {
		const n = Number(level);
		if ((SHOW_BY_LEVELS as readonly number[]).includes(n))
			query.showBy = n as ShowByLevel;
		else issues.push({ param: P.showBy, reason: `unknown level "${level}"` });
	}

	const basis = params.get(P.basis);
	if (basis !== null) {
		if ((QUERY_BASES as readonly string[]).includes(basis)) {
			query.scope.basis = basis as QueryBasis;
		} else {
			issues.push({ param: P.basis, reason: `unknown basis "${basis}"` });
		}
	}

	const asOf = params.get(P.asOf);
	if (asOf !== null) {
		if (/^\d{4}-\d{2}-\d{2}$/.test(asOf)) query.scope.asOf = asOf;
		else issues.push({ param: P.asOf, reason: "not an ISO date" });
	}

	const uuidParam = (name: string): string | undefined => {
		const v = params.get(name);
		if (v === null || v === "") return undefined;
		if (isUuid(v)) return v;
		issues.push({ param: name, reason: "not a valid id" });
		return undefined;
	};

	const hipParam = (name: string): string | undefined => {
		const v = params.get(name);
		if (v === null || v === "") return undefined;
		if (isHipId(v)) return v;
		issues.push({ param: name, reason: "not a valid hazard id" });
		return undefined;
	};
	const typeId = hipParam(P.hazardType);
	const clusterId = hipParam(P.hazardCluster);
	const hazardId = hipParam(P.hazard);
	if (typeId || clusterId || hazardId) {
		query.where.hazard = {
			...(typeId && { typeId }),
			...(clusterId && { clusterId }),
			...(hazardId && { hazardId }),
		};
	}

	const divisionId = uuidParam(P.division);
	const regionId = uuidParam(P.region);
	if (divisionId && regionId) {
		// Two place facets: refuse. Keeping either one would quietly answer a
		// different question than the one asked.
		issues.push({
			param: P.region,
			reason: "region and division cannot be combined",
			refusal: QUERY_REFUSALS.regionAndDivision,
		});
	} else if (divisionId) {
		query.where.geo = { divisionId };
	} else if (regionId) {
		query.where.region = { regionId };
	}

	const from = params.get(P.from);
	const to = params.get(P.to);
	for (const [name, v] of [
		[P.from, from],
		[P.to, to],
	] as const) {
		if (v !== null && v !== "" && !isPartialDate(v)) {
			issues.push({
				param: name,
				reason: "not a date (YYYY, YYYY-MM or YYYY-MM-DD)",
			});
		}
	}
	const okFrom = from && isPartialDate(from) ? from : undefined;
	const okTo = to && isPartialDate(to) ? to : undefined;
	if (okFrom || okTo) {
		query.where.time = {
			...(okFrom && { from: okFrom }),
			...(okTo && { to: okTo }),
		};
	}

	const sectors: string[] = [];
	for (const v of params.getAll(P.sector)) {
		if (isUuid(v)) sectors.push(v);
		else issues.push({ param: P.sector, reason: "not a valid id" });
	}
	if (sectors.length) query.where.sectors = [...new Set(sectors)];

	const effects: QueryHumanEffect[] = [];
	for (const v of params.getAll(P.effect)) {
		if ((HUMAN_EFFECTS as readonly string[]).includes(v)) {
			effects.push(v as QueryHumanEffect);
		} else {
			issues.push({ param: P.effect, reason: `unknown effect "${v}"` });
		}
	}
	if (effects.length) query.where.humanEffects = [...new Set(effects)];

	const disasterEventId = uuidParam(P.disasterEvent);
	if (disasterEventId) query.where.disasterEventId = disasterEventId;
	const hazardousEventId = uuidParam(P.hazardousEvent);
	if (hazardousEventId) query.where.hazardousEventId = hazardousEventId;

	return { query, issues };
}

/**
 * Writes delta.query/1 as URL search parameters. Defaults are left out, so
 * the shortest URL reproduces the view; parse(serialise(q)) equals q.
 */
export function serializeDeltaQuery(query: DeltaQuery): URLSearchParams {
	const params = new URLSearchParams();
	if (query.dimension !== DEFAULT_QUERY.dimension) {
		params.set(P.dimension, query.dimension);
	}
	if (query.measure) params.set(P.measure, query.measure);
	if (query.minAttGrade) params.set(P.minAttGrade, query.minAttGrade);
	if (query.showBy && query.showBy !== 1)
		params.set(P.showBy, String(query.showBy));
	if (query.scope.basis !== "published") params.set(P.basis, query.scope.basis);
	if (query.scope.asOf) params.set(P.asOf, query.scope.asOf);
	const w = query.where;
	if (w.hazard?.typeId) params.set(P.hazardType, w.hazard.typeId);
	if (w.hazard?.clusterId) params.set(P.hazardCluster, w.hazard.clusterId);
	if (w.hazard?.hazardId) params.set(P.hazard, w.hazard.hazardId);
	if (w.geo?.divisionId) params.set(P.division, w.geo.divisionId);
	if (w.region?.regionId) params.set(P.region, w.region.regionId);
	if (w.time?.from) params.set(P.from, w.time.from);
	if (w.time?.to) params.set(P.to, w.time.to);
	for (const s of w.sectors ?? []) params.append(P.sector, s);
	for (const e of w.humanEffects ?? []) params.append(P.effect, e);
	if (w.disasterEventId) params.set(P.disasterEvent, w.disasterEventId);
	if (w.hazardousEventId) params.set(P.hazardousEvent, w.hazardousEventId);
	return params;
}

/**
 * Applies filters that an embedding page locks (for example a disaster event
 * page embedding the Disaster impact dashboard). Locked values win over the
 * URL, so an embed cannot be widened by editing the link.
 */
export function withLockedFilters(
	query: DeltaQuery,
	locked: Partial<Pick<DeltaQuery, "dimension">> & {
		where?: Partial<DeltaQuery["where"]>;
	},
): DeltaQuery {
	const where = { ...query.where, ...(locked.where ?? {}) };
	// A locked place facet replaces the other one from the URL, so an embed
	// locked to a division cannot be moved to a region, or the reverse.
	if (locked.where?.geo) delete where.region;
	if (locked.where?.region) delete where.geo;
	return {
		...query,
		dimension: locked.dimension ?? query.dimension,
		where,
	};
}
