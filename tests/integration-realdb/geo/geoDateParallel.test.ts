import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";

// PD-DEC-152: the first geo.date_floor caught data_exception in an EXCEPTION
// block. An exception block starts a subtransaction, which PostgreSQL cannot
// do in parallel mode, so a parallel plan that called it failed with "cannot
// start commands during a parallel operation". Migration 20261122100000
// rewrites it without an exception block. These tests check that it returns
// exactly what the first version returned, and that a forced-parallel
// CREATE TABLE AS that calls it succeeds.

const probe = `geo_parallel_probe_${randomUUID().replace(/-/g, "")}`;
const probeOut = `${probe}_out`;
const ROWS = 200000;

// Settings that make the planner choose a parallel plan for any table scan.
const forceParallel = [
	sql`SET LOCAL parallel_setup_cost = 0`,
	sql`SET LOCAL parallel_tuple_cost = 0`,
	sql`SET LOCAL min_parallel_table_scan_size = 0`,
	sql`SET LOCAL max_parallel_workers_per_gather = 2`,
];

function planText(rows: unknown[]): string {
	return rows
		.map((r) => Object.values(r as Record<string, unknown>)[0])
		.join("\n");
}

type DateCase = {
	input: string | null;
	floor: string | null;
	ceil: string | null;
	precision: "day" | "month" | "year" | "none";
};

// Expected outputs are those of the first geo.date_floor, geo.date_ceil and
// geo.date_precision (migration 20260928120000), where make_date raised
// data_exception for an impossible date and the handler returned NULL.
const none = (input: string | null): DateCase => ({
	input,
	floor: null,
	ceil: null,
	precision: "none",
});
const cases: DateCase[] = [
	// Full dates.
	{ input: "2020-03-15", floor: "2020-03-15", ceil: "2020-03-15", precision: "day" },
	{ input: "2020-12-31", floor: "2020-12-31", ceil: "2020-12-31", precision: "day" },
	{ input: "2021-04-30", floor: "2021-04-30", ceil: "2021-04-30", precision: "day" },
	{ input: "2020-02-29", floor: "2020-02-29", ceil: "2020-02-29", precision: "day" },
	{ input: "2000-02-29", floor: "2000-02-29", ceil: "2000-02-29", precision: "day" },
	{ input: "0001-01-01", floor: "0001-01-01", ceil: "0001-01-01", precision: "day" },
	{ input: "9999-12-31", floor: "9999-12-31", ceil: "9999-12-31", precision: "day" },
	none("2019-02-29"), // not a leap year
	none("1900-02-29"), // century, not a leap year
	none("2015-02-30"),
	none("2020-04-31"),
	none("2020-01-32"),
	none("2020-13-01"),
	none("2020-99-01"),
	none("2020-00-10"),
	none("2020-05-00"),
	none("0000-01-01"),
	// Year and month.
	{ input: "2020-06", floor: "2020-06-01", ceil: "2020-06-30", precision: "month" },
	{ input: "2020-02", floor: "2020-02-01", ceil: "2020-02-29", precision: "month" },
	{ input: "2019-02", floor: "2019-02-01", ceil: "2019-02-28", precision: "month" },
	{ input: "2020-12", floor: "2020-12-01", ceil: "2020-12-31", precision: "month" },
	{ input: "9999-12", floor: "9999-12-01", ceil: "9999-12-31", precision: "month" },
	none("2020-00"),
	none("2020-13"),
	none("0000-06"),
	// Year only.
	{ input: "2020", floor: "2020-01-01", ceil: "2020-12-31", precision: "year" },
	{ input: "0001", floor: "0001-01-01", ceil: "0001-12-31", precision: "year" },
	{ input: "9999", floor: "9999-01-01", ceil: "9999-12-31", precision: "year" },
	none("0000"),
	// Anything else.
	none(""),
	none(null),
	none("abcd"),
	none("unknown"),
	none("20200315"),
	none("2020-3-5"),
	none("2020-03-5"),
	none("202"),
	none("20201"),
	none(" 2020"),
	none("2020 "),
	none("2020\n"),
	none("2020-06-15T00:00"),
	none("2020/06/15"),
	none("-2020"),
	none("٢٠٢٠"), // Arabic-Indic digits do not match [0-9]
];

describe("geo date functions without an exception block", () => {
	beforeAll(async () => {
		// A regular table, not a temporary one: parallel workers cannot scan
		// temporary tables. One row in four is an impossible date.
		await dr.execute(
			sql.raw(`
				CREATE TABLE public.${probe} AS
				SELECT g AS id,
					CASE g % 4
						WHEN 0 THEN '2015-02-30'
						WHEN 1 THEN (2000 + g % 20)::text
						WHEN 2 THEN (2000 + g % 20)::text || '-06'
						ELSE (2000 + g % 20)::text || '-06-15'
					END AS d
				FROM generate_series(1, ${ROWS}) g
			`),
		);
		await dr.execute(sql.raw(`ANALYZE public.${probe}`));
	});

	afterAll(async () => {
		await dr.execute(sql.raw(`DROP TABLE IF EXISTS public.${probeOut}`));
		await dr.execute(sql.raw(`DROP TABLE IF EXISTS public.${probe}`));
	});

	it("marks every geo date function parallel safe and immutable", async () => {
		const res = await dr.execute(sql`
			SELECT p.proname AS name, p.proparallel AS parallel, p.provolatile AS volatile
			FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
			WHERE n.nspname = 'geo'
				AND p.proname IN ('date_floor', 'date_ceil', 'date_precision')
			ORDER BY p.proname
		`);
		expect(res.rows).toEqual([
			{ name: "date_ceil", parallel: "s", volatile: "i" },
			{ name: "date_floor", parallel: "s", volatile: "i" },
			{ name: "date_precision", parallel: "s", volatile: "i" },
		]);
	});

	it("has no exception block in geo.date_floor", async () => {
		const res = await dr.execute(sql`
			SELECT p.prosrc AS src
			FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
			WHERE n.nspname = 'geo' AND p.proname = 'date_floor'
		`);
		expect(String((res.rows[0] as { src: string }).src)).not.toMatch(
			/\bEXCEPTION\b/i,
		);
	});

	it("returns what the first version returned for every reference input", async () => {
		const values = sql.join(
			cases.map((c, i) => sql`(${i}::int, ${c.input}::text)`),
			sql`, `,
		);
		const res = await dr.execute(sql`
			SELECT v.i AS i,
				geo.date_floor(v.t)::text AS floor,
				geo.date_ceil(v.t)::text AS ceil,
				geo.date_precision(v.t) AS precision
			FROM (VALUES ${values}) AS v(i, t)
			ORDER BY v.i
		`);
		const got = (res.rows as Array<Record<string, unknown>>).map((r) => ({
			input: cases[Number(r.i)].input,
			floor: r.floor ?? null,
			ceil: r.ceil ?? null,
			precision: r.precision,
		}));
		expect(got).toEqual(cases);
	});

	it("a forced-parallel CREATE TABLE AS that calls geo.date_floor succeeds", async () => {
		const ctas = `
			CREATE TABLE public.${probeOut} AS
			SELECT id, geo.date_floor(d) AS f FROM public.${probe}
		`;
		await dr.transaction(async (tx) => {
			for (const s of forceParallel) await tx.execute(s);
			const plan = await tx.execute(sql.raw(`EXPLAIN (VERBOSE) ${ctas}`));
			const text = planText(plan.rows);
			expect(text).toMatch(/Gather/);
			expect(text).toMatch(/Parallel Seq Scan/);
			await tx.execute(sql.raw(ctas));
		});
		const res = await dr.execute(
			sql.raw(`
				SELECT count(*)::int AS n,
					count(*) FILTER (WHERE f IS NULL)::int AS undated
				FROM public.${probeOut}
			`),
		);
		expect(res.rows[0]).toEqual({ n: ROWS, undated: ROWS / 4 });
	});

	it("date_floor, date_ceil and date_precision succeed under a parallel plan", async () => {
		await dr.transaction(async (tx) => {
			for (const s of forceParallel) await tx.execute(s);
			const res = await tx.execute(
				sql.raw(`
					SELECT
						count(*) FILTER (WHERE geo.date_floor(d) IS NULL)::int AS undated,
						count(*) FILTER (WHERE geo.date_ceil(d) IS NOT NULL)::int AS ceiled,
						count(*) FILTER (WHERE geo.date_precision(d) = 'month')::int AS months
					FROM public.${probe}
				`),
			);
			expect(res.rows[0]).toEqual({
				undated: ROWS / 4,
				ceiled: (ROWS * 3) / 4,
				months: ROWS / 4,
			});
		});
	});

	it("a filter on date_floor succeeds under a parallel plan", async () => {
		await dr.transaction(async (tx) => {
			for (const s of forceParallel) await tx.execute(s);
			const res = await tx.execute(
				sql.raw(`
					SELECT count(*)::int AS n FROM public.${probe}
					WHERE geo.date_floor(d) >= DATE '2010-01-01'
				`),
			);
			// Year is 2000 + g % 20. For g % 4 = 1, 2, 3 that gives 2, 3 and 3
			// of every 5 rows in 2010..2019: 8 / 20 of all rows.
			expect(res.rows[0]).toEqual({ n: (ROWS * 8) / 20 });
		});
	});
});
