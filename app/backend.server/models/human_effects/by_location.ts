// Human effects by location: load and save the simple grid per effect and
// location (PD-DEC-168 to 172; ADR option C). Grid rules and the stored row
// patterns are in ~/frontend/human_effects/locationGrid.ts.
//
// Storage:
// - detail and total rows in human_dsg + the effect table, with
//   human_dsg.division_id set to the location (null = location not
//   specified);
// - presence and total per location in human_category_presence_division;
// - the record-level row in human_category_presence stays the sum over the
//   locations, so readers that join it on record_id do not change.
//
// Saving one location replaces only the rows the grid owns there: the grid
// patterns and the all-null total row. Earlier rows with other splits
// (detailed disability types, custom columns, Displaced timing) are kept.
import { sql } from "drizzle-orm";
import { Tx } from "~/db.server";
import { HumanEffectsTable } from "~/frontend/human_effects/defs";
import {
	DsgRow,
	LocationGrid,
	Presence,
	gridToRows,
	gridTotal,
	locationPresence,
	mergePresence,
	rowCell,
	isTotalRow,
	rowsToGrid,
	sumTotals,
	validateGrid,
	GridError,
} from "~/frontend/human_effects/locationGrid";
import {
	LocationSummary,
	buildLocationSummary,
} from "~/frontend/human_effects/locationSummary";

export const LOCATION_TABLES: HumanEffectsTable[] = [
	"Deaths",
	"Injured",
	"Missing",
	"Affected",
	"Displaced",
];

interface TableInfo {
	table: string;
	metric: string;
	/** presence and total column stem in the presence tables */
	presence: string;
	/** other effect-table columns that must be empty on rows the grid owns */
	emptyCols: string[];
	asOf: boolean;
}

export function tableInfo(t: HumanEffectsTable): TableInfo {
	switch (t) {
		case "Deaths":
			return { table: "deaths", metric: "deaths", presence: "deaths", emptyCols: [], asOf: false };
		case "Injured":
			return { table: "injured", metric: "injured", presence: "injured", emptyCols: [], asOf: false };
		case "Missing":
			return { table: "missing", metric: "missing", presence: "missing", emptyCols: [], asOf: true };
		case "Affected":
			// The grid enters directly affected people. Rows holding indirectly
			// affected figures are kept as they are.
			return { table: "affected", metric: "direct", presence: "affected_direct", emptyCols: ["indirect"], asOf: false };
		case "Displaced":
			return {
				table: "displaced",
				metric: "displaced",
				presence: "displaced",
				emptyCols: ["assisted", "timing", "duration", "as_of"],
				asOf: false,
			};
		default:
			throw new Error("invalid table type: " + t);
	}
}

const ident = (s: string) => sql.raw(`"${s.replace(/"/g, "")}"`);
const customEmpty = sql`(hd."custom" IS NULL OR hd."custom" = '{}'::jsonb OR (
	SELECT COUNT(*) FROM jsonb_each(hd."custom") WHERE jsonb_typeof(value) != 'null') = 0)`;

export interface FootprintLocation {
	divisionId: string;
	name: string;
	level: number | null;
	parentName: string | null;
}

/** The record's footprint divisions, in the order they were saved. */
export async function footprintLocations(
	tx: Tx,
	recordId: string,
	lang: string,
): Promise<FootprintLocation[]> {
	const res = await tx.execute(sql`
		SELECT d."id" AS id,
			COALESCE(d."name"->>${lang}, d."name"->>'en') AS name,
			d."level" AS level,
			COALESCE(p."name"->>${lang}, p."name"->>'en') AS parent
		FROM "disaster_records_division" drd
		JOIN "division" d ON d."id" = drd."division_id"
		LEFT JOIN "division" p ON p."id" = d."parent_id"
		WHERE drd."disaster_record_id" = ${recordId}
		ORDER BY lower(COALESCE(d."name"->>${lang}, d."name"->>'en')),
			lower(COALESCE(p."name"->>${lang}, p."name"->>'en')) NULLS FIRST,
			drd."id"`);
	return res.rows.map((r: any) => ({
		divisionId: String(r.id),
		name: String(r.name ?? ""),
		level: r.level == null ? null : Number(r.level),
		parentName: r.parent == null ? null : String(r.parent),
	}));
}

interface StoredRow extends DsgRow {
	divisionId: string | null;
	dsgId: string;
	owned: boolean;
	asOf: string | null;
}

async function storedRows(
	tx: Tx,
	t: HumanEffectsTable,
	recordId: string,
): Promise<StoredRow[]> {
	const info = tableInfo(t);
	const empties = info.emptyCols.map((c) => sql`t.${ident(c)} IS NULL`);
	const res = await tx.execute(sql`
		SELECT hd."id" AS dsg_id, hd."division_id", hd."sex", hd."age", hd."disability",
			hd."global_poverty_line", hd."national_poverty_line",
			t.${ident(info.metric)} AS value,
			${info.asOf ? sql`t."as_of"` : sql`NULL`} AS as_of,
			(${customEmpty} ${empties.length ? sql` AND ${sql.join(empties, sql` AND `)}` : sql``}) AS clean
		FROM "human_dsg" hd
		JOIN ${ident(info.table)} t ON t."dsg_id" = hd."id"
		WHERE hd."record_id" = ${recordId}`);
	return res.rows.map((r: any) => {
		const row: StoredRow = {
			dsgId: String(r.dsg_id),
			divisionId: r.division_id == null ? null : String(r.division_id),
			sex: r.sex ?? null,
			age: r.age ?? null,
			disability: r.disability ?? null,
			globalPovertyLine: r.global_poverty_line ?? null,
			nationalPovertyLine: r.national_poverty_line ?? null,
			value: r.value == null ? NaN : Number(r.value),
			asOf: r.as_of == null ? null : String(r.as_of),
			owned: false,
		};
		row.owned =
			Boolean(r.clean) &&
			!isNaN(row.value) &&
			(isTotalRow(row) || rowCell(row) !== null);
		return row;
	});
}

export interface LocationData {
	divisionId: string | null;
	grid: LocationGrid;
	presence: Presence;
	/** earlier rows with other splits, kept as they are */
	kept: number;
	asOf: string | null;
	total: number | null;
}

export interface EffectData {
	table: HumanEffectsTable;
	recordPresence: Presence;
	recordTotal: number | null;
	locations: LocationData[];
}

async function presenceRows(tx: Tx, recordId: string) {
	const res = await tx.execute(sql`
		SELECT * FROM "human_category_presence_division" WHERE "record_id" = ${recordId}`);
	return res.rows as Record<string, any>[];
}

async function recordPresenceRow(tx: Tx, recordId: string) {
	const res = await tx.execute(sql`
		SELECT * FROM "human_category_presence" WHERE "record_id" = ${recordId} LIMIT 1`);
	return (res.rows[0] as Record<string, any> | undefined) ?? null;
}

const toNum = (v: unknown): number | null =>
	v == null ? null : isNaN(Number(v)) ? null : Number(v);

/** Grid data for every effect and location (footprint divisions plus not specified). */
export async function loadByLocation(
	tx: Tx,
	recordId: string,
	divisionIds: string[],
): Promise<EffectData[]> {
	const pres = await presenceRows(tx, recordId);
	const rec = await recordPresenceRow(tx, recordId);
	const out: EffectData[] = [];
	for (const t of LOCATION_TABLES) {
		const info = tableInfo(t);
		const rows = await storedRows(tx, t, recordId);
		const locs: (string | null)[] = [...divisionIds, null];
		// Rows on a place no longer in the footprint show under not specified.
		const inFootprint = new Set(divisionIds);
		const locOf = (d: string | null) => (d !== null && inFootprint.has(d) ? d : null);
		const locations: LocationData[] = locs.map((d) => {
			const mine = rows.filter((r) => locOf(r.divisionId) === d);
			const { grid, kept } = rowsToGrid(mine.filter((r) => r.owned));
			const p = pres.find((x) => (x.division_id ?? null) === d);
			let presence: Presence = p ? (p[info.presence] ?? null) : null;
			let total: number | null = p ? toNum(p[info.presence + "_total"]) : null;
			if (!p && d === null && !pres.length && rec) {
				// A record saved before 4 Dec 2026: its figures are all here.
				presence = rec[info.presence] ?? null;
				total = toNum(rec[info.presence + "_total"]);
			}
			if (total == null) total = gridTotal(grid);
			return {
				divisionId: d,
				grid,
				presence,
				kept: kept + mine.filter((r) => !r.owned).length,
				asOf: mine.find((r) => r.asOf)?.asOf ?? null,
				total,
			};
		});
		out.push({
			table: t,
			recordPresence: rec ? (rec[info.presence] ?? null) : null,
			recordTotal: rec ? toNum(rec[info.presence + "_total"]) : null,
			locations,
		});
	}
	return out;
}


/**
 * The first time a record saved before 4 Dec 2026 is saved by location, its
 * record-level presence and totals become the "location not specified" row,
 * so earlier figures stay in the record total.
 */
async function seedLegacy(tx: Tx, recordId: string) {
	const pres = await presenceRows(tx, recordId);
	if (pres.length) return;
	const rec = await recordPresenceRow(tx, recordId);
	if (rec) {
		const cols = ["deaths", "injured", "missing", "affected_direct", "affected_indirect", "displaced"];
			const names = cols.flatMap((c) => [c, c + "_total"]);
			await tx.execute(sql`
				INSERT INTO "human_category_presence_division" ("record_id", "division_id",
					${sql.join(names.map(ident), sql`, `)})
				VALUES (${recordId}, NULL, ${sql.join(names.map((n) => sql`${rec[n] ?? null}`), sql`, `)})`);
	}
}

export type SaveResult =
	| {
			ok: true;
			total: number | null;
			presence: Presence;
			recordTotal: number | null;
			recordPresence: Presence;
	  }
	| { ok: false; errors: GridError[] | string };

async function insertDetail(
	tx: Tx,
	info: TableInfo,
	recordId: string,
	divisionId: string | null,
	r: Omit<DsgRow, "value">,
	value: number,
	asOf: string | null,
) {
	const ins = await tx.execute(sql`
		INSERT INTO "human_dsg" ("record_id", "division_id", "sex", "age", "disability",
			"global_poverty_line", "national_poverty_line", "custom")
		VALUES (${recordId}, ${divisionId}, ${r.sex}, ${r.age}, ${r.disability},
			${r.globalPovertyLine}, ${r.nationalPovertyLine}, '{}'::jsonb)
		RETURNING "id"`);
	const dsgId = String((ins.rows[0] as any).id);
	if (info.asOf) {
		await tx.execute(sql`
			INSERT INTO ${ident(info.table)} ("dsg_id", ${ident(info.metric)}, "as_of")
			VALUES (${dsgId}, ${value}, ${asOf})`);
	} else {
		await tx.execute(sql`
			INSERT INTO ${ident(info.table)} ("dsg_id", ${ident(info.metric)})
			VALUES (${dsgId}, ${value})`);
	}
}

/**
 * Saves one effect at one location. divisionId null = location not
 * specified; otherwise it must be in the record's footprint. Callers check
 * the record belongs to the user's country.
 */
export async function saveLocationGrid(
	tx: Tx,
	recordId: string,
	t: HumanEffectsTable,
	divisionId: string | null,
	/** undefined keeps the stored choice; values always make it Yes */
	chosenPresence: Presence | undefined,
	grid: LocationGrid,
	asOf: string | null,
): Promise<SaveResult> {
	const info = tableInfo(t);
	const errors = validateGrid(grid);
	if (errors.length) return { ok: false, errors };

	if (divisionId !== null) {
		const fp = await tx.execute(sql`
			SELECT 1 FROM "disaster_records_division"
			WHERE "disaster_record_id" = ${recordId} AND "division_id" = ${divisionId}`);
		if (!fp.rows.length) return { ok: false, errors: "location_not_in_footprint" };
	}

	await seedLegacy(tx, recordId);

	// Replace the rows the grid owns at this location.
	const rows = await storedRows(tx, t, recordId);
	const mine = rows.filter((r) => r.owned && r.divisionId === divisionId);
	for (const r of mine) {
		await tx.execute(sql`DELETE FROM ${ident(info.table)} WHERE "dsg_id" = ${r.dsgId}`);
		await tx.execute(sql`DELETE FROM "human_dsg" WHERE "id" = ${r.dsgId}`);
	}
	for (const r of gridToRows(grid)) {
		await insertDetail(tx, info, recordId, divisionId, r, r.value, asOf);
	}
	const total = gridTotal(grid);
	if (total != null) {
		// One all-null total row per record and location (PMO rule 2).
		await insertDetail(
			tx,
			info,
			recordId,
			divisionId,
			{ sex: null, age: null, disability: null, globalPovertyLine: null, nationalPovertyLine: null },
			total,
			null,
		);
	}

	let chosen: Presence = chosenPresence ?? null;
	if (chosenPresence === undefined) {
		const cur = (await presenceRows(tx, recordId)).find(
			(x) => (x.division_id ?? null) === divisionId,
		);
		chosen = cur ? ((cur[info.presence] ?? null) as Presence) : null;
	}
	const presence = locationPresence(chosen, grid);
	await tx.execute(sql`
		INSERT INTO "human_category_presence_division" ("record_id", "division_id",
			${ident(info.presence)}, ${ident(info.presence + "_total")})
		VALUES (${recordId}, ${divisionId}, ${presence}, ${total})
		ON CONFLICT ("record_id", "division_id")
		DO UPDATE SET ${ident(info.presence)} = EXCLUDED.${ident(info.presence)},
			${ident(info.presence + "_total")} = EXCLUDED.${ident(info.presence + "_total")}`);

	const rec = await syncRecordLevel(tx, recordId, t);
	return { ok: true, total, presence, recordTotal: rec.total, recordPresence: rec.presence };
}

/**
 * The record-level presence row follows the locations: presence merged,
 * total summed. The record's "use as total" group for this effect is
 * cleared, because the totals are now kept per location.
 */
export async function syncRecordLevel(
	tx: Tx,
	recordId: string,
	t: HumanEffectsTable,
): Promise<{ total: number | null; presence: Presence }> {
	const info = tableInfo(t);
	const pres = await presenceRows(tx, recordId);
	const presence = mergePresence(pres.map((p) => (p[info.presence] ?? null) as Presence));
	const total = sumTotals(pres.map((p) => toNum(p[info.presence + "_total"])));
	const groupCol = info.table + "_total_group_column_names";
	const upd = await tx.execute(sql`
		UPDATE "human_category_presence"
		SET ${ident(info.presence)} = ${presence},
			${ident(info.presence + "_total")} = ${total},
			${ident(groupCol)} = 'null'::jsonb
		WHERE "record_id" = ${recordId}
		RETURNING "id"`);
	if (!upd.rows.length) {
		await tx.execute(sql`
			INSERT INTO "human_category_presence" ("record_id", ${ident(info.presence)},
				${ident(info.presence + "_total")}, ${ident(groupCol)})
			VALUES (${recordId}, ${presence}, ${total}, 'null'::jsonb)`);
	}
	return { total, presence };
}

/**
 * "Category presence" chosen once per effect for the record (variant 1).
 * Stored on the "location not specified" row; a location holding figures
 * still makes the record Yes.
 */
export async function setRecordPresenceChoice(
	tx: Tx,
	recordId: string,
	t: HumanEffectsTable,
	value: Presence,
): Promise<Presence> {
	const info = tableInfo(t);
	await seedLegacy(tx, recordId);
	await tx.execute(sql`
		INSERT INTO "human_category_presence_division" ("record_id", "division_id", ${ident(info.presence)})
		VALUES (${recordId}, NULL, ${value})
		ON CONFLICT ("record_id", "division_id")
		DO UPDATE SET ${ident(info.presence)} = EXCLUDED.${ident(info.presence)}`);
	return (await syncRecordLevel(tx, recordId, t)).presence;
}

/**
 * A place removed from the footprint: its rows move to "location not
 * specified" and nothing is deleted (ADR section 4). Call after the footprint
 * is saved. Detail rows are merged into the not-specified cells.
 */
export async function moveRemovedLocations(tx: Tx, recordId: string) {
	const fp = await tx.execute(sql`
		SELECT "division_id" FROM "disaster_records_division" WHERE "disaster_record_id" = ${recordId}`);
	const keep = new Set(fp.rows.map((r: any) => String(r.division_id)));
	const pres = await presenceRows(tx, recordId);
	const gone = pres.map((p) => p.division_id).filter((d) => d != null && !keep.has(String(d))) as string[];
	const dsgGone = await tx.execute(sql`
		SELECT DISTINCT "division_id" FROM "human_dsg"
		WHERE "record_id" = ${recordId} AND "division_id" IS NOT NULL`);
	for (const r of dsgGone.rows as any[]) {
		const d = String(r.division_id);
		if (!keep.has(d) && !gone.includes(d)) gone.push(d);
	}
	if (!gone.length) return;
	for (const t of LOCATION_TABLES) {
		const info = tableInfo(t);
		const rows = await storedRows(tx, t, recordId);
		const merged = rows.filter(
			(r) => r.owned && (r.divisionId === null || gone.includes(r.divisionId as string)),
		);
		if (!merged.some((r) => r.divisionId !== null)) continue;
		const { grid } = rowsToGrid(merged);
		const p = pres.filter((x) => x.division_id == null || gone.includes(String(x.division_id)));
		const chosen = mergePresence(p.map((x) => (x[info.presence] ?? null) as Presence));
		const asOf = merged.find((r) => r.asOf)?.asOf ?? null;
		// Move the owned rows to not specified, then rewrite not specified.
		for (const r of merged) {
			if (r.divisionId !== null) {
				await tx.execute(sql`UPDATE "human_dsg" SET "division_id" = NULL WHERE "id" = ${r.dsgId}`);
			}
		}
		// rowsToGrid added the merged locations' total rows together.
		await saveLocationGrid(tx, recordId, t, null, chosen, grid, asOf);
	}
	// Rows the grid does not own move too, so nothing is lost.
	await tx.execute(sql`
		UPDATE "human_dsg" SET "division_id" = NULL
		WHERE "record_id" = ${recordId} AND "division_id" IS NOT NULL
		AND NOT (${keep.size ? sql`"division_id" IN (${sql.join([...keep].map((k) => sql`${k}::uuid`), sql`, `)})` : sql`FALSE`})`);
	await tx.execute(sql`
		DELETE FROM "human_category_presence_division"
		WHERE "record_id" = ${recordId} AND "division_id" IS NOT NULL
		AND NOT (${keep.size ? sql`"division_id" IN (${sql.join([...keep].map((k) => sql`${k}::uuid`), sql`, `)})` : sql`FALSE`})`);
	for (const t of LOCATION_TABLES) await syncRecordLevel(tx, recordId, t);
}

/** Human effects by location for the record page (PD-DEC-173). */
export async function loadLocationSummary(
	tx: Tx,
	recordId: string,
	lang: string,
): Promise<LocationSummary> {
	const [footprint, divisionRows, recordRow] = await Promise.all([
		footprintLocations(tx, recordId, lang),
		presenceRows(tx, recordId),
		recordPresenceRow(tx, recordId),
	]);
	// Same place label as the entry page: "Name (Parent)".
	const labelled = footprint.map((f) => ({
		divisionId: f.divisionId,
		name: f.parentName ? `${f.name} (${f.parentName})` : f.name,
	}));
	return buildLocationSummary(labelled, divisionRows, recordRow);
}
