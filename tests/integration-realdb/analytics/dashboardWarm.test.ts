import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import { parseDeltaQuery } from "~/utils/deltaQuery";
import { clearDashboardCache } from "~/backend.server/models/analytics/dashboard/dashboardCache.server";
import {
	clearDataVersionMemo,
	tenantDataVersion,
} from "~/backend.server/models/analytics/dashboard/dataVersion.server";
import { tenantsToWarm, warmView } from "~/backend.server/models/analytics/dashboard/dashboardWarm.server";
import { getImpactPageData } from "~/backend.server/models/analytics/dashboard/impactPage.server";

// PD-DEC-153: the data stamp changes on a record save and on a human-effects
// save, and a warmed view is the one the route then reads from the cache.
const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-warm@");
const rec = randomUUID();

const stamp = async () => {
	clearDataVersionMemo();
	return tenantDataVersion(ids.countryAccountId);
};

/** Waits for PostgreSQL to publish the writer's table counters (asynchronous). */
async function stampAfterWrite(before: string | null): Promise<string | null> {
	for (let i = 0; i < 40; i++) {
		const now = await stamp();
		if (now !== before) return now;
		await new Promise((r) => setTimeout(r, 250));
	}
	return stamp();
}

describe("dashboard data stamp and warm-up", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		await dr.execute(sql`
			INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, hip_type_id)
			VALUES (${rec}, ${ids.countryAccountId}, 'published', '2015-03-01', '1042')`);
	});

	afterAll(async () => {
		await dr.execute(sql`DELETE FROM human_category_presence WHERE record_id = ${rec}`);
		await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${ids.countryAccountId}`);
		await cleanupTestUser(ids);
		clearDashboardCache();
	});

	it("changes when a record is saved", async () => {
		const before = await stamp();
		expect(before).not.toBeNull();
		await dr.execute(sql`UPDATE disaster_records SET updated_at = NOW() + interval '1 second' WHERE id = ${rec}`);
		expect(await stamp()).not.toBe(before);
	});

	it("changes when a human-effects row is saved", async () => {
		const before = await stamp();
		await dr.transaction(async (tx) => {
			await tx.execute(sql`INSERT INTO human_category_presence (record_id, deaths, deaths_total) VALUES (${rec}, true, 3)`);
			await tx.execute(sql`SELECT pg_stat_force_next_flush()`);
		});
		expect(await stampAfterWrite(before)).not.toBe(before);
	});

	it("lists a country once it has enough records", async () => {
		expect(await tenantsToWarm(1)).toContain(ids.countryAccountId);
		expect(await tenantsToWarm(1_000_000_000)).not.toContain(ids.countryAccountId);
	});

	it("fills the cache entries the route reads", async () => {
		clearDashboardCache();
		const a = await warmView(ids.countryAccountId, "public", "", "Testland");
		// The route's read for the same view: parsed from the same empty URL.
		const { query } = parseDeltaQuery(new URLSearchParams(""));
		const ctx = { countryAccountsId: ids.countryAccountId, audience: "public" as const, tenantName: "Testland", provisional: false };
		const b = await getImpactPageData(query, ctx);
		// The same objects: the route's read came from the entries warmView made.
		a.forEach((part, i) => expect(b[i]).toBe(part));
		expect(a[0].tiles.find((t) => t.measure === "deaths")?.cell.value).toBe(3);
	});
});
