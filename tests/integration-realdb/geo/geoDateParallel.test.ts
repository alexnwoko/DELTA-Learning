import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { sql } from "drizzle-orm";
import { randomUUID } from "crypto";
import { dr } from "~/db.server";

// PD-DEC-152: geo.date_floor has an EXCEPTION block, which PostgreSQL cannot
// run inside a parallel worker. Migration 20261122100000 marks it, and the two
// functions that call it, PARALLEL RESTRICTED. A query that calls them under a
// plan forced to be parallel must succeed.

const probe = `geo_parallel_probe_${randomUUID().replace(/-/g, "")}`;
const ROWS = 100000;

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

describe("geo date functions under a parallel plan", () => {
	beforeAll(async () => {
		// A regular table, not a temporary one: parallel workers cannot scan
		// temporary tables. One row in four is an impossible date, so the
		// exception handler in geo.date_floor runs as well as being entered.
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
		await dr.execute(sql.raw(`DROP TABLE IF EXISTS public.${probe}`));
	});

	it("marks every geo date function parallel restricted and keeps it immutable", async () => {
		const res = await dr.execute(sql`
			SELECT p.proname AS name, p.proparallel AS parallel, p.provolatile AS volatile
			FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
			WHERE n.nspname = 'geo'
				AND p.proname IN ('date_floor', 'date_ceil', 'date_precision')
			ORDER BY p.proname
		`);
		expect(res.rows).toEqual([
			{ name: "date_ceil", parallel: "r", volatile: "i" },
			{ name: "date_floor", parallel: "r", volatile: "i" },
			{ name: "date_precision", parallel: "r", volatile: "i" },
		]);
	});

	it("the forced settings give a parallel plan on the probe table", async () => {
		await dr.transaction(async (tx) => {
			for (const s of forceParallel) await tx.execute(s);
			const res = await tx.execute(
				sql.raw(`EXPLAIN SELECT count(*) FROM public.${probe}`),
			);
			expect(planText(res.rows)).toMatch(/Gather/);
		});
	});

	it("date_floor, date_ceil and date_precision succeed over many rows", async () => {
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
