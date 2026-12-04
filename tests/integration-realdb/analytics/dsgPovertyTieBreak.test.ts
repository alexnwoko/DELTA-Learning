import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import { getImpactPanels5to16 } from "~/backend.server/models/analytics/dashboard/impactPanels5to16.server";
import { DEFAULT_QUERY } from "~/utils/deltaQuery";

// PD-DEC-170 grid: one record writes sex by age, age by global poverty line and
// age by national poverty line (all two dimensions), plus sex, age and
// disability for people with a disability. The age panel must read the sex by
// age split (everyone counted), not a poverty-line split (only the people whose
// poverty status was entered).

const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-dsgpov@");
const rec = randomUUID();
const dsgIds: string[] = [];

const ctx = () => ({
	countryAccountsId: ids.countryAccountId,
	audience: "public" as const,
	tenantName: "Testland",
	provisional: false,
});

async function row(
	dims: { sex?: string; age?: string; disability?: string; gpl?: string; npl?: string },
	deaths: number,
) {
	const id = randomUUID();
	dsgIds.push(id);
	await dr.execute(sql`
		INSERT INTO human_dsg (id, record_id, sex, age, disability, global_poverty_line, national_poverty_line)
		VALUES (${id}, ${rec}, ${dims.sex ?? null}, ${dims.age ?? null}, ${dims.disability ?? null}, ${dims.gpl ?? null}, ${dims.npl ?? null})`);
	await dr.execute(sql`INSERT INTO deaths (dsg_id, deaths) VALUES (${id}, ${deaths})`);
}

describe("grid splits with poverty lines: the age panel reads the sex by age split", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		await dr.execute(sql`
			INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, hip_type_id)
			VALUES (${rec}, ${ids.countryAccountId}, 'published', '2020-03-01', '1042')`);
		await dr.execute(sql`INSERT INTO human_category_presence (record_id, deaths, deaths_total) VALUES (${rec}, true, 6)`);
		await row({ sex: "f", age: "15-64" }, 3);
		await row({ sex: "m", age: "15-64" }, 2);
		await row({ sex: "f", age: "65+" }, 1);
		await row({ age: "15-64", gpl: "below" }, 1);
		await row({ age: "15-64", npl: "below" }, 4);
		await row({ age: "15-64", npl: "above" }, 1);
		await row({ sex: "f", age: "15-64", disability: "with_disability_unspecified" }, 1);
	});

	afterAll(async () => {
		await dr.execute(sql`DELETE FROM deaths WHERE dsg_id IN (${sql.join(dsgIds.map((d) => sql`${d}`), sql`, `)})`);
		await dr.execute(sql`DELETE FROM human_dsg WHERE record_id = ${rec}`);
		await dr.execute(sql`DELETE FROM human_category_presence WHERE record_id = ${rec}`);
		await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${ids.countryAccountId}`);
		await cleanupTestUser(ids);
	});

	it("counts age from sex by age, not from a poverty-line split", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		const age = Object.fromEntries(p.disaggregation.rows.filter((r) => r.dimension === "age").map((r) => [r.category, r.cell.value]));
		expect(age).toEqual({ "15-64": 5, "65+": 1 });
	});

	it("counts sex from sex by age", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		const sex = Object.fromEntries(p.disaggregation.rows.filter((r) => r.dimension === "sex").map((r) => [r.category, r.cell.value]));
		expect(sex).toEqual({ Female: 4, Male: 2 });
	});

	it("counts people with a disability from the disability rows only", async () => {
		const p = await getImpactPanels5to16(DEFAULT_QUERY, ctx());
		expect(p.disabilityBySex.rows.map((r) => [r.sex, r.cell.value])).toEqual([["Female", 1]]);
	});
});
