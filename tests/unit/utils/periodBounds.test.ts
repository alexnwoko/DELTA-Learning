import { describe, expect, it } from "vitest";
import { parseDeltaQuery, periodEnd, periodStart } from "~/utils/deltaQuery";

// /en/analytics?from=1900&to=1901 gave a 500 (PMO, 2026-11-21): the loaders
// cast the period to date, and SQL rejects "1900"::date. A bare year or
// month is widened to the whole period; an impossible date is refused.
describe("period bounds", () => {
	it("widens a year or a month to its first and last day", () => {
		expect([periodStart("1900"), periodEnd("1901")]).toEqual(["1900-01-01", "1901-12-31"]);
		expect([periodStart("2020-02"), periodEnd("2020-02")]).toEqual(["2020-02-01", "2020-02-29"]);
		expect([periodStart("2021-02"), periodEnd("2021-02")]).toEqual(["2021-02-01", "2021-02-28"]);
		expect([periodStart("2020-03-15"), periodEnd("2020-03-15")]).toEqual(["2020-03-15", "2020-03-15"]);
	});

	it("gives nothing for a date that does not exist or is not a date", () => {
		for (const v of ["2020-13", "2020-02-30", "2020-00-10", "19x0", "", null, undefined]) {
			expect(periodStart(v)).toBeNull();
			expect(periodEnd(v)).toBeNull();
		}
	});

	it("keeps a valid year period and drops an impossible date, naming it", () => {
		const ok = parseDeltaQuery(new URLSearchParams("from=1900&to=1901"));
		expect(ok.query.where.time).toEqual({ from: "1900", to: "1901" });
		const bad = parseDeltaQuery(new URLSearchParams("from=2020-13&to=2020-02-30"));
		expect(bad.query.where.time).toBeUndefined();
		expect(bad.issues.map((i) => i.param).sort()).toEqual(["from", "to"]);
	});
});
