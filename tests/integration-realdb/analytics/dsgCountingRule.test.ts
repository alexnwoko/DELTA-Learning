import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import { getImpactPanels5to16 } from "~/backend.server/models/analytics/dashboard/impactPanels5to16.server";
import { DEFAULT_QUERY } from "~/utils/deltaQuery";

// PD-DEC-128 counting rule for the reported sex, age and disability panels:
// each record contributes one split, the one holding the needed dimensions
// with the fewest others, summed over the rest. Deaths, four records:
// r1 sex only: f 10, m 6 (and a total row of 16 that never counts)
// r2 sex and age: f 0-14 2, f 15-64 3, m 15-64 4
// r3 both kinds: sex only f 5, m 5; and sex and age f 0-14 5, m 15-64 5 (must count once)
// r4 shaped like migrated and training accounts, sex, age and disability on every row:
//    f 15-64 none 7, f 15-64 psychosocial 1, m 65+ none 2, m 65+ physical_dwarfism 3

const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-dsgrule@");
const rec = { r1: randomUUID(), r2: randomUUID(), r3: randomUUID(), r4: randomUUID() };
const dsgIds: string[] = [];

const ctx = () => ({
	countryAccountsId: ids.countryAccountId,
	audience: "public" as const,
	tenantName: "Testland",
	provisional: false,
});

async function row(record: string, dims: { sex?: string; age?: string; disability?: string }, deaths: number) {
	const id = randomUUID();
	dsgIds.push(id);
	await dr.execute(sql`
		INSERT INTO human_dsg (id, record_id, sex, age, disability)
		VALUES (${id}, ${record}, ${dims.sex ?? null}, ${dims.age ?? null}, ${dims.disability ?? null})`);
	await dr.execute(sql`INSERT INTO deaths (dsg_id, deaths) VALUES (${id}, ${deaths})`);
}

describe("reported sex, age and disability: the counting rule (PD-DEC-128)", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		for (const id of Object.values(rec)) {
			await dr.execute(sql`
				INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, hip_type_id)
				VALUES (${id}, ${ids.countryAccountId}, 'published', '2020-03-01', '1042')`);
		}
		await dr.execute(sql`
			INSERT INTO human_category_presence (record_id, deaths, deaths_total) VALUES
			(${rec.r1}, true, 16), (${rec.r2}, true, 9), (${rec.r3}, true, 10), (${rec.r4}, true, 13)`);
		await row(rec.r1, {}, 16);
		await row(rec.r1, { sex: "f" }, 10);
		await row(rec.r1, { sex: "m" }, 6);
		await row(rec.r2, { sex: "f", age: "0-14" }, 2);
		await row(rec.r2, { sex: "f", age: "15-64" }, 3);
		await row(rec.r2, { sex: "m", age: "15-64" }, 4);
		await row(rec.r3, { sex: "f" }, 5);
		await row(rec.r3, { sex: "m" }, 5);
		await row(rec.r3, { sex: "f", age: "0-14" }, 5);
		await row(rec.r3, { sex: "m", age: "15-64" }, 5);
		await row(rec.r4, { sex: "f", age: "15-64", disability: "none" }, 7);
		await row(rec.r4, { sex: "f", age: "15-64", disability: "psychosocial" }, 1);
		await row(rec.r4, { sex: "m", age: "65+", disability: "none" }, 2);
		await row(rec.r4, { sex: "m", age: "65+", disability: "physical_dwarfism" }, 3);
	});

	afterAll(async () => {
		const all = sql.join(Object.values(rec).map((r) => sql`${r}`), sql`, `);
		await dr.execute(sql`DELETE FROM deaths WHERE dsg_id IN (${sql.join(dsgIds.map((d) => sql`${d}`), sql`, `)})`);
		await dr.execute(sql`DELETE FROM human_dsg WHERE record_id IN (${all})`);
		await dr.execute(sql`DELETE FROM human_category_presence WHERE record_id IN (${all})`);
		await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${ids.countryAccountId}`);
		await cleanupTestUser(ids);
	});

	it("counts a sex-only split, a sex-and-age split and a three-way split by sex, each record once", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		const sex = Object.fromEntries(p.disaggregation.rows.filter((r) => r.dimension === "sex").map((r) => [r.category, r.cell.value]));
		// f: r1 10 + r2 5 + r3 5 (sex-only split, not 5 + 5) + r4 8; m: 6 + 4 + 5 + 5.
		expect(sex).toEqual({ Female: 28, Male: 20 });
	});

	it("counts age from the splits that carry it, never from a sex-only split", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		const age = Object.fromEntries(p.disaggregation.rows.filter((r) => r.dimension === "age").map((r) => [r.category, r.cell.value]));
		expect(age).toEqual({ "0-14": 7, "15-64": 20, "65+": 5 });
	});

	it("reads disability from the three-way rows and states coverage per record", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		const dis = Object.fromEntries(p.disaggregation.rows.filter((r) => r.dimension === "disability").map((r) => [r.category, r.cell.value]));
		expect(dis).toEqual({ none: 9, physical_dwarfism: 3, psychosocial: 1 });
		expect(p.disaggregation.coverage).toEqual({ recordsWithBreakdown: 4, recordsTotal: 4 });
	});

	it("gives people with a disability by sex and by age (PD-DEC-128 item 4)", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		expect(p.disabilityBySex.rows.map((r) => [r.sex, r.cell.value])).toEqual([["Female", 1], ["Male", 3]]);
		expect(p.disabilityBySex.byAge.map((r) => [r.age, r.cell.value])).toEqual([["15-64", 1], ["65+", 3]]);
		expect(p.disabilityBySex.coverage.recordsWithBreakdown).toBe(1);
		expect(p.disabilityBySex.ageCoverage.recordsWithBreakdown).toBe(1);
	});
});
