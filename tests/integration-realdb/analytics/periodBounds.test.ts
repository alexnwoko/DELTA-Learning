import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import { getImpactPanels5to16 } from "~/backend.server/models/analytics/dashboard/impactPanels5to16.server";
import { DEFAULT_QUERY, type DeltaQuery } from "~/utils/deltaQuery";

// /en/analytics?from=1900&to=1901 gave a 500 (invalid input syntax for type
// date): the record filter cast the bare year to date. A year or month now
// covers its whole period. One record dated 2020-03-01, 4 deaths.

const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-period@");
const rec = randomUUID();
const ctx = () => ({ countryAccountsId: ids.countryAccountId, audience: "public" as const, tenantName: "Testland", provisional: false });
const withPeriod = (from: string, to: string): DeltaQuery => ({ ...DEFAULT_QUERY, where: { ...DEFAULT_QUERY.where, time: { from, to } } });

describe("a period given as bare years or months (PMO, 2026-11-21)", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		await dr.execute(sql`
			INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, end_date, hip_type_id)
			VALUES (${rec}, ${ids.countryAccountId}, 'published', '2020-03-01', '2020-03-02', '1042')`);
		await dr.execute(sql`INSERT INTO human_category_presence (record_id, deaths, deaths_total) VALUES (${rec}, true, 4)`);
	});

	afterAll(async () => {
		await dr.execute(sql`DELETE FROM human_category_presence WHERE record_id = ${rec}`);
		await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${ids.countryAccountId}`);
		await cleanupTestUser(ids);
	});

	it("answers 1900 to 1901 with no records instead of failing", async () => {
		const p = await getImpactPanels5to16(withPeriod("1900", "1901"), ctx());
		expect(p.completeness.rows.find((r) => r.key === "deaths")?.recordsTotal ?? 0).toBe(0);
	});

	it("counts a record inside a year period and a month period", async () => {
		for (const [from, to] of [["2020", "2020"], ["2020-03", "2020-03"]]) {
			const p = await getImpactPanels5to16(withPeriod(from, to), ctx());
			expect(p.completeness.rows.find((r) => r.key === "deaths")?.recordsTotal).toBe(1);
		}
	});
});
