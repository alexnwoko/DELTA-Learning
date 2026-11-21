import "../setup";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { dr } from "~/db.server";
import { sql } from "drizzle-orm";
import { countryAccountsTable } from "~/drizzle/schema/countryAccountsTable";
import { CountryAccountsRepository } from "~/db/queries/countryAccountsRepository";

// PD-DEC-133: a signed-in user always sees which instance they are in. When
// the instance has no website name, the top menu shows the account's country.
describe("CountryAccountsRepository.getCountryName", () => {
	it("returns the country of the account, fictional countries included", async () => {
		// Plain SQL: the PGlite test schema has no countries.type yet (P1-42).
		const inserted = await dr.execute(
			sql`INSERT INTO countries (name, iso3) VALUES ('Disaster Land', 'DSL') RETURNING id`,
		);
		const country = { id: (inserted.rows[0] as { id: string }).id };
		const [account] = await dr
			.insert(countryAccountsTable)
			.values({ shortDescription: "Training", countryId: country.id })
			.returning();
		expect(await CountryAccountsRepository.getCountryName(account.id)).toBe(
			"Disaster Land",
		);
	});

	it("returns null for an unknown or empty id", async () => {
		expect(
			await CountryAccountsRepository.getCountryName(
				"00000000-0000-4000-8000-000000000000",
			),
		).toBeNull();
		expect(await CountryAccountsRepository.getCountryName("")).toBeNull();
	});
});

describe("root loader falls back to the country name", () => {
	it("passes the fallback, not the raw website name, to the top menu", () => {
		const src = readFileSync(join(process.cwd(), "app/root.tsx"), "utf8");
		expect(src).toContain("confSiteName: siteName,");
		expect(src).toMatch(
			/if \(!siteName && !onAdminRoute && userForRoute\)[\s\S]*?getCountryName\(accountId\)/,
		);
	});
});
