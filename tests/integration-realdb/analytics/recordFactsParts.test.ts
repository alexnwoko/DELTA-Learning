import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import {
	getAffectedPeopleByHazardFilters,
	getHumanEffectsGrouped,
	withRecordFacts,
	type HazardFilters,
} from "~/backend.server/models/analytics/hazard-analysis";
import { plausibilitySourceFields } from "~/utils/plausibility";

// The records-in-scope copy (withRecordFacts) reads the plausibility flags
// and the displaced parts computed once per view. Its figures must equal the
// per-query path's: flagged records, relocated people left out of the
// displaced headline, retired records left out, and the period and hazard
// filters applied when the copy is made.
const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-facts@");
const rec = {
	flagged: randomUUID(),
	relocated: randomUUID(),
	retired: randomUUID(),
	other: randomUUID(),
};
const dsg = randomUUID();

const base = (): HazardFilters => ({
	countryAccountsId: ids.countryAccountId,
	hazardTypeId: null,
	hazardClusterId: null,
	specificHazardId: null,
	geographicLevelId: null,
	fromDate: null,
	toDate: null,
	audience: "public",
});

describe("records-in-scope copy gives the per-query figures", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		const flags = JSON.stringify({
			migration: { plausibility_flags: [{ code: "TEST", fields: [plausibilitySourceFields("deaths")[0]] }] },
		});
		const retired = JSON.stringify({ migration: { retired: true } });
		const rows: [string, string, string, string | null][] = [
			[rec.flagged, "2011-03-01", "1042", flags],
			[rec.relocated, "2015-07", "1042", null],
			[rec.retired, "2015-08-01", "1042", retired],
			[rec.other, "2020", "1037", null],
		];
		for (const [id, start, type, legacy] of rows) {
			await dr.execute(sql`
				INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, hip_type_id, legacy_data)
				VALUES (${id}, ${ids.countryAccountId}, 'published', ${start}, ${type}, ${legacy}::jsonb)`);
		}
		await dr.execute(sql`
			INSERT INTO human_category_presence (record_id, deaths, deaths_total, displaced, displaced_total) VALUES
			(${rec.flagged}, true, 5, null, null),
			(${rec.relocated}, true, 2, true, 30),
			(${rec.retired}, true, 900, null, null),
			(${rec.other}, true, 1, null, null)`);
		// 30 displaced, of whom 10 relocated after the event (reactive, permanent).
		await dr.execute(sql`INSERT INTO human_dsg (id, record_id) VALUES (${dsg}, ${rec.relocated})`);
		await dr.execute(sql`
			INSERT INTO displaced (dsg_id, timing, duration, displaced) VALUES
			(${dsg}, 'reactive', 'short', 20),
			(${dsg}, 'reactive', 'permanent', 10)`);
	});

	afterAll(async () => {
		await dr.execute(sql`DELETE FROM displaced WHERE dsg_id = ${dsg}`);
		await dr.execute(sql`DELETE FROM human_dsg WHERE id = ${dsg}`);
		await dr.execute(sql`DELETE FROM human_category_presence WHERE record_id IN (${rec.flagged}, ${rec.relocated}, ${rec.retired}, ${rec.other})`);
		await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${ids.countryAccountId}`);
		await cleanupTestUser(ids);
	});

	const cases: [string, Partial<HazardFilters>][] = [
		["no filter", {}],
		["period 2011 to 2016", { fromDate: "2011", toDate: "2016" }],
		["hazard type 1037", { hazardTypeId: "1037" }],
	];

	for (const [name, extra] of cases) {
		it(`matches on ${name}`, async () => {
			const f = { ...base(), ...extra };
			const plain = await getAffectedPeopleByHazardFilters(f);
			const plainYears = await getHumanEffectsGrouped(f, "year");
			const [copy, copyYears] = await withRecordFacts(f, async () => [
				await getAffectedPeopleByHazardFilters(f),
				await getHumanEffectsGrouped(f, "year"),
			] as const);
			expect(copy).toEqual(plain);
			expect(copyYears).toEqual(plainYears);
		});
	}

	it("keeps the rules the copy must carry", async () => {
		const f = base();
		const m = await withRecordFacts(f, () => getAffectedPeopleByHazardFilters(f));
		// The retired record (900 deaths) is left out; the flagged one counts and is flagged.
		expect(m.measures.deaths.value).toBe(8);
		expect(m.measures.deaths.recordsFlagged).toBe(1);
		// Displaced headline: 30 minus the 10 relocated after the event.
		expect(m.measures.displaced.value).toBe(20);
	});
});
