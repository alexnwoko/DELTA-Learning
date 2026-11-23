import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";
import { createTestIds, createTestUser, cleanupTestUser } from "../test-helpers";
import { parseDeltaQuery } from "~/utils/deltaQuery";
import { getDashboardFilterOptions } from "~/frontend/analytics/dashboard/filterOptions.server";
import { refreshGeoReadModel } from "~/backend.server/models/geo/refresh";

// PD-DEC-159: the Analysis hazard filters count from the Geoportal read
// model; until it is built for a country, the page must say the filters
// are being prepared rather than grey every hazard out.
const ids = createTestIds();
ids.userEmail = ids.userEmail.replace("@", "-hzready@");

describe("hazard filters readiness", () => {
	beforeAll(async () => {
		await createTestUser(ids);
		await dr.execute(sql`
			INSERT INTO disaster_records (id, country_accounts_id, "approvalStatus", start_date, hip_type_id)
			VALUES (${randomUUID()}, ${ids.countryAccountId}, 'published', '2015-03-01', '1042')`);
	});
	afterAll(async () => {
		await dr.execute(sql`DELETE FROM geo.refresh_log WHERE country_accounts_id = ${ids.countryAccountId}`).catch(() => {});
		await dr.execute(sql`DELETE FROM disaster_records WHERE country_accounts_id = ${ids.countryAccountId}`);
		await cleanupTestUser(ids);
	});

	it("is not ready while the read model has never been built for the country", async () => {
		await dr.execute(sql`DELETE FROM geo.refresh_log WHERE country_accounts_id = ${ids.countryAccountId}`);
		const { query } = parseDeltaQuery(new URLSearchParams(""));
		const o = await getDashboardFilterOptions(ids.countryAccountId, query, "public", "en");
		expect(o.hazardFiltersReady).toBe(false);
		expect(o.hazardFiltersNote).toBe("preparing");
		// The page started the Geoportal's background build: the read model appears by itself.
		let built = false;
		for (let i = 0; i < 80 && !built; i++) {
			const r = await dr.execute(sql`SELECT 1 FROM geo.refresh_log WHERE country_accounts_id = ${ids.countryAccountId}`);
			built = r.rows.length > 0;
			if (!built) await new Promise((res) => setTimeout(res, 250));
		}
		expect(built).toBe(true);
	});

	it("never offers all-disabled selects when the read model is built but counts nothing", async () => {
		// A refresh_log row with no impact_atom rows for the country: a build that counted nothing.
		await refreshGeoReadModel(ids.countryAccountId);
		await dr.execute(sql`DELETE FROM geo.impact_atom WHERE country_accounts_id = ${ids.countryAccountId}`);
		const { query } = parseDeltaQuery(new URLSearchParams(""));
		// A fresh query shape, so the cached tree from another test is not reused.
		const o = await getDashboardFilterOptions(ids.countryAccountId, { ...query, measure: "injured" } as typeof query, "public", "en");
		expect(o.hazardFiltersReady).toBe(false);
		// The country has a record, so the counts are still being prepared.
		expect(o.hazardFiltersNote).toBe("preparing");
	});

	it("is ready, with the country's hazard counted, once the read model is built", async () => {
		await refreshGeoReadModel(ids.countryAccountId);
		const { query } = parseDeltaQuery(new URLSearchParams(""));
		const o = await getDashboardFilterOptions(ids.countryAccountId, query, "public", "en");
		expect(o.hazardFiltersReady).toBe(true);
		expect(o.hazardFiltersNote).toBeNull();
		expect(o.hazardTree?.types.find((x) => x.id === "1042")?.recordCountSubtree).toBe(1);
	});
});
