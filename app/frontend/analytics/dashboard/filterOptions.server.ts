// What the shared filter bar needs on the Analysis dashboard: the HIPs
// hazard tree (with record counts, for the hazard drop-downs and chips),
// the tenant's level-1 divisions and its regions (the "Area" control).
// Server only. Each part fails soft: a missing part hides its control
// rather than breaking the page.
import { sql } from "drizzle-orm";
import { dr } from "~/db.server";
import { cachedDashboard } from "~/backend.server/models/analytics/dashboard/dashboardCache.server";
import { getHazardTree, readModelRefreshedAt } from "~/backend.server/models/geo/queries";
import { ensureFreshReadModel } from "~/backend.server/models/geo/freshness";
import { listRegions } from "~/backend.server/models/geo/regions";
import { flattenHazardTree, type HazardTree, type NestedHazardTree } from "~/frontend/geoportal/GeoFilterBar";
import type { PlaceOptions } from "~/frontend/geoportal/filterBarState";
import type { ApprovalAudience } from "~/utils/approvalBasis";
import type { DeltaQuery } from "~/utils/deltaQuery";

export interface DashboardFilterOptions {
	hazardTree: HazardTree | null;
	/**
	 * False while the hazard counts cannot be trusted: the tree failed, or the
	 * Geoportal read model it counts from has not been built for this country.
	 * The page then says the hazard filters are being prepared instead of
	 * showing every hazard greyed out (PD-DEC-159).
	 */
	hazardFiltersReady: boolean;
	/**
	 * Why the hazard selects are not shown: "preparing" while the counts are
	 * not built (or the build counted nothing for a country that has records),
	 * "none" when the read model is built and no hazard is recorded in scope.
	 * Null when the selects are shown. Never a row of all-disabled selects.
	 */
	hazardFiltersNote: "preparing" | "none" | null;
	place: PlaceOptions;
	/** The From and To year selects: the tenant's record years, kept within 1900 to this year (FR-AN-003). */
	years: { min: number; max: number };
}

/** Levels 1 and 2, so the row can offer "Place, level 1" then "Level 2" under it. */
async function placeDivisions(countryAccountsId: string, lang: string): Promise<NonNullable<PlaceOptions["divisions"]>> {
	const { rows } = await dr.execute(sql`
		SELECT "id"::text AS id,
			COALESCE("name" ->> ${lang}, "name" ->> 'en', "national_id", "id"::text) AS name,
			"level"::int AS level,
			"parent_id"::text AS "parentId"
		FROM "division"
		WHERE "level" IN (1, 2) AND "country_accounts_id" = ${countryAccountsId}
		ORDER BY "level", 2`);
	return (rows as { id: string; name: string; level: number; parentId: string | null }[]).map((r) => ({
		id: r.id,
		name: r.name,
		level: Number(r.level),
		parentId: r.parentId,
	}));
}

const FIRST_YEAR = 1900;

/**
 * The tenant's first and last record years. Dates are ISO text (YYYY,
 * YYYY-MM or YYYY-MM-DD), so a text range and MIN/MAX give the bounds
 * without parsing every row (about 1 s on the largest tenant, against 9 s
 * when parsing). Cached per tenant with the dashboard loaders.
 */
function recordYears(countryAccountsId: string): Promise<{ min: number; max: number }> {
	const thisYear = new Date().getFullYear();
	return cachedDashboard("filterYears", [{ countryAccountsId }], async () => {
		const { rows } = await dr.execute(sql`
			SELECT left(MIN("start_date"), 4) AS min, left(MAX("start_date"), 4) AS max
			FROM "disaster_records"
			WHERE "country_accounts_id" = ${countryAccountsId}
				AND "start_date" >= ${String(FIRST_YEAR)} AND "start_date" < ${String(thisYear + 1)}`);
		const r = (rows as { min: string | null; max: string | null }[])[0];
		const min = Number(r?.min);
		const max = Number(r?.max);
		return {
			min: Number.isInteger(min) && min >= FIRST_YEAR ? min : FIRST_YEAR,
			max: Number.isInteger(max) && max <= thisYear ? max : thisYear,
		};
	});
}

export async function getDashboardFilterOptions(
	countryAccountsId: string,
	query: DeltaQuery,
	audience: ApprovalAudience,
	lang: string,
): Promise<DashboardFilterOptions> {
	const [tree, divisions, regions, years, builtAt] = await Promise.all([
		// The tree counts records under each node; the bar disables empty ones.
		getHazardTree(countryAccountsId, { query, audience, notApplied: [] }, lang).catch(() => null),
		placeDivisions(countryAccountsId, lang).catch(() => []),
		listRegions(countryAccountsId, lang).catch(() => []),
		recordYears(countryAccountsId).catch(() => ({ min: FIRST_YEAR, max: new Date().getFullYear() })),
		readModelRefreshedAt(countryAccountsId).catch(() => null),
	]);
	const hazard = await hazardFiltersState(countryAccountsId, tree === null ? null : flattenHazardTree(tree as NestedHazardTree | null), builtAt);
	// "Being prepared" ends by itself: start the Geoportal's own background
	// build, never awaited, one per tenant at a time (PD-DEC-159; an
	// Analysis-only reader never opened the Geoportal, so nothing built it).
	if (hazard.hazardFiltersNote === "preparing") ensureFreshReadModel(countryAccountsId);
	return {
		// Geoportal's flattener: the nested G6 tree to the bar's three lists.
		hazardTree: flattenHazardTree(tree as NestedHazardTree | null),
		...hazard,
		place: {
			divisions,
			regions: regions.map((r) => ({ regionId: r.regionId, name: r.name, kind: r.kind })),
		},
		years,
	};
}

/**
 * Whether the hazard selects can be shown (PD-DEC-159). Shown only when the
 * read model is built and counts at least one hazard; otherwise a line says
 * why, so the page never shows every hazard greyed out.
 */
async function hazardFiltersState(
	countryAccountsId: string,
	tree: HazardTree | null,
	builtAt: string | null,
): Promise<{ hazardFiltersReady: boolean; hazardFiltersNote: "preparing" | "none" | null }> {
	if (!tree || builtAt === null) return { hazardFiltersReady: false, hazardFiltersNote: "preparing" };
	if (tree.types.some((x) => x.recordCountSubtree > 0)) return { hazardFiltersReady: true, hazardFiltersNote: null };
	// Built but empty: still being prepared when the country has records, else nothing is recorded.
	const { rows } = await dr.execute(sql`
		SELECT EXISTS (SELECT 1 FROM public."disaster_records" WHERE "country_accounts_id" = ${countryAccountsId}) AS has`);
	const has = Boolean((rows[0] as { has?: boolean } | undefined)?.has);
	return { hazardFiltersReady: false, hazardFiltersNote: has ? "preparing" : "none" };
}
