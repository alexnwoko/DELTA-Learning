import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import {
	saveLocationGrid,
	moveRemovedLocations,
	loadByLocation,
} from "~/backend.server/models/human_effects/by_location";
import { emptyGrid, type LocationGrid } from "~/frontend/human_effects/locationGrid";

// Human effects by location, end to end (PD-DEC-172). One record with two
// footprint places D1 and D2 plus "location not specified":
//   deaths D1 = 4 (m 15-64 3, f 0-14 1), D2 = 2 (f 65+ 2), not specified = 1 (by hand).
// The record-level presence total must be the sum, 7. Removing D2 from the
// footprint moves its figures to not specified; the record total stays 7.

const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-byloc@");
const div = { r1: randomUUID(), d1: randomUUID(), d2: randomUUID() };
const rec = randomUUID();

function grid(p: Partial<LocationGrid>): LocationGrid {
	return { ...emptyGrid(), ...p };
}

async function recordDeaths(): Promise<{ total: number | null; presence: boolean | null }> {
	const res = await dr.execute(sql`
		SELECT deaths, deaths_total FROM human_category_presence WHERE record_id = ${rec}`);
	const r = res.rows[0] as any;
	return { total: r?.deaths_total == null ? null : Number(r.deaths_total), presence: r?.deaths ?? null };
}

async function allNullDeathRows(): Promise<{ division_id: string | null; deaths: number }[]> {
	const res = await dr.execute(sql`
		SELECT hd.division_id, d.deaths::int AS deaths
		FROM human_dsg hd JOIN deaths d ON d.dsg_id = hd.id
		WHERE hd.record_id = ${rec} AND hd.sex IS NULL AND hd.age IS NULL AND hd.disability IS NULL
			AND hd.global_poverty_line IS NULL AND hd.national_poverty_line IS NULL
		ORDER BY hd.division_id NULLS LAST`);
	return res.rows as any;
}

async function cleanup() {
	const t = ids.countryAccountId;
	if (!t) return;
	await dr.execute(sql`DELETE FROM deaths WHERE dsg_id IN (SELECT id FROM human_dsg WHERE record_id = ${rec})`);
	await dr.execute(sql`DELETE FROM human_dsg WHERE record_id = ${rec}`);
	await dr.execute(sql`DELETE FROM human_category_presence_division WHERE record_id = ${rec}`);
	await dr.execute(sql`DELETE FROM human_category_presence WHERE record_id = ${rec}`);
	await dr.execute(sql`DELETE FROM disaster_records_division WHERE disaster_record_id = ${rec}`);
	await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${t}`);
	await dr.execute(sql`DELETE FROM division WHERE country_accounts_id = ${t} AND level = 2`);
	await dr.execute(sql`DELETE FROM division WHERE country_accounts_id = ${t}`);
}

describe("human effects by location: save, record total and removing a place (PD-DEC-172)", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		await cleanup();
		const t = ids.countryAccountId;
		for (const [id, parent, level, nat] of [
			[div.r1, null, 1, "R1"],
			[div.d1, div.r1, 2, "D1"],
			[div.d2, div.r1, 2, "D2"],
		] as const) {
			await dr.execute(sql`
				INSERT INTO division (id, parent_id, country_accounts_id, name, level, national_id, import_id)
				VALUES (${id}, ${parent}, ${t}, ${JSON.stringify({ en: nat })}::jsonb, ${level}, ${nat}, ${nat.toLowerCase()})`);
		}
		await dr.execute(sql`
			INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date)
			VALUES (${rec}, ${t}, 'draft', '2026-10-12')`);
		for (const d of [div.d1, div.d2]) {
			await dr.execute(sql`
				INSERT INTO disaster_records_division (disaster_record_id, division_id) VALUES (${rec}, ${d})`);
		}
	});

	afterAll(async () => {
		await cleanup();
		await cleanupTestUser(ids);
	});

	it("saves two places and not specified; the record total is their sum", async () => {
		await dr.transaction(async (tx) => {
			const a = await saveLocationGrid(tx, rec, "Deaths", div.d1, true, grid({ sexAge: { "m|15-64": 3, "f|0-14": 1 } }), null);
			expect(a).toMatchObject({ ok: true, total: 4 });
			const b = await saveLocationGrid(tx, rec, "Deaths", div.d2, true, grid({ sexAge: { "f|65+": 2 } }), null);
			expect(b).toMatchObject({ ok: true, total: 2 });
			const c = await saveLocationGrid(tx, rec, "Deaths", null, true, grid({ manualTotal: 1 }), null);
			expect(c).toMatchObject({ ok: true, total: 1, recordTotal: 7 });
		});
		expect(await recordDeaths()).toEqual({ total: 7, presence: true });
		// PMO rule 2: one all-null total row per location, none record-wide extra.
		const totals = await allNullDeathRows();
		expect(totals.map((r) => r.deaths).sort()).toEqual([1, 2, 4]);
		expect(totals.filter((r) => r.division_id === null)).toHaveLength(1);
	});

	it("re-saving a place replaces its rows instead of adding to them", async () => {
		await dr.transaction(async (tx) => {
			const r = await saveLocationGrid(tx, rec, "Deaths", div.d1, true, grid({ sexAge: { "m|15-64": 3, "f|0-14": 1 } }), null);
			expect(r).toMatchObject({ ok: true, total: 4, recordTotal: 7 });
		});
		expect(await recordDeaths()).toEqual({ total: 7, presence: true });
		expect((await allNullDeathRows()).map((r) => r.deaths).sort()).toEqual([1, 2, 4]);
	});

	it("rejects a place that is not in the footprint", async () => {
		await dr.transaction(async (tx) => {
			const r = await saveLocationGrid(tx, rec, "Deaths", div.r1, true, grid({ sexAge: { "m|15-64": 1 } }), null);
			expect(r).toEqual({ ok: false, errors: "location_not_in_footprint" });
		});
		expect(await recordDeaths()).toEqual({ total: 7, presence: true });
	});

	it("removing a place moves its figures to not specified and keeps the record total", async () => {
		await dr.execute(sql`
			DELETE FROM disaster_records_division WHERE disaster_record_id = ${rec} AND division_id = ${div.d2}`);
		await dr.transaction(async (tx) => {
			await moveRemovedLocations(tx, rec);
		});
		expect(await recordDeaths()).toEqual({ total: 7, presence: true });
		const left = await dr.execute(sql`
			SELECT COUNT(*)::int AS n FROM human_dsg WHERE record_id = ${rec} AND division_id = ${div.d2}`);
		expect((left.rows[0] as any).n).toBe(0);
		const pres = await dr.execute(sql`
			SELECT division_id, deaths_total::int AS t FROM human_category_presence_division
			WHERE record_id = ${rec} ORDER BY division_id NULLS LAST`);
		expect((pres.rows as any[]).map((r) => [r.division_id, r.t])).toEqual([
			[div.d1, 4],
			[null, 3],
		]);
		await dr.transaction(async (tx) => {
			const data = await loadByLocation(tx, rec, [div.d1]);
			const deaths = data.find((e) => e.table === "Deaths")!;
			expect(deaths.recordTotal).toBe(7);
			expect(deaths.locations.map((l) => [l.divisionId, l.total])).toEqual([
				[div.d1, 4],
				[null, 3],
			]);
		});
	});
});
