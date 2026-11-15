import { afterEach, describe, expect, it, vi } from "vitest";
import { sql } from "drizzle-orm";
import * as db from "~/db.server";
import {
	executeAnalytics,
	executeLookup,
	FACTS_LANES,
	poolHasSpare,
	withRecordFacts,
	type HazardFilters,
} from "~/backend.server/models/analytics/hazard-analysis";

const pool = (totalCount: number, idleCount: number, waitingCount = 0) => ({
	totalCount,
	idleCount,
	waitingCount,
	options: { max: 10 },
});

describe("poolHasSpare", () => {
	it("allows an extra lane on an empty pool", () => {
		expect(poolHasSpare(pool(0, 0))).toBe(true);
	});
	it("keeps the reserve free", () => {
		// 7 open, none idle: 3 free, one more leaves 2 = reserve -> allowed
		expect(poolHasSpare(pool(7, 0))).toBe(true);
		// 8 open, none idle: 2 free, one more would cut into the reserve
		expect(poolHasSpare(pool(8, 0))).toBe(false);
		// full pool with idle connections counts them as free
		expect(poolHasSpare(pool(10, 3))).toBe(true);
	});
	it("never adds a lane while anyone waits", () => {
		expect(poolHasSpare(pool(2, 0, 1))).toBe(false);
	});
	it("gives no extra lane to a client without pool counters", () => {
		expect(poolHasSpare(undefined)).toBe(false);
		expect(poolHasSpare({} as never)).toBe(false);
	});
});

describe("withRecordFacts lane gating", () => {
	const filters: HazardFilters = {
		countryAccountsId: "c1",
		hazardTypeId: null,
		hazardClusterId: null,
		specificHazardId: null,
		geographicLevelId: null,
		fromDate: null,
		toDate: null,
		audience: "public",
	};
	const realClient = (db.dr as any).$client;

	afterEach(() => {
		vi.restoreAllMocks();
		(db.dr as any).$client = realClient;
	});

	function fakeDb(stats: ReturnType<typeof pool>) {
		(db.dr as any).$client = stats;
		const txs: { execute: ReturnType<typeof vi.fn> }[] = [];
		const spy = vi
			.spyOn(db.dr, "transaction")
			.mockImplementation(async (fn: any) => {
				stats.totalCount++; // the fake pool hands out a connection
				const tx = { execute: vi.fn(async () => ({ rows: [] })) };
				txs.push(tx);
				return fn(tx);
			});
		return { spy, txs };
	}

	it("opens all lanes when the pool has spare connections", async () => {
		const { spy } = fakeDb(pool(0, 0));
		await withRecordFacts(filters, async () => "ok");
		expect(spy).toHaveBeenCalledTimes(FACTS_LANES);
	});

	it("opens only lane 0 when the pool is busy, and the view completes", async () => {
		const { spy } = fakeDb(pool(9, 0));
		await expect(withRecordFacts(filters, async () => "ok")).resolves.toBe(
			"ok",
		);
		expect(spy).toHaveBeenCalledTimes(1);
	});

	it("opens only lane 0 when requests are already waiting", async () => {
		const { spy } = fakeDb(pool(3, 0, 2));
		await withRecordFacts(filters, async () => "ok");
		expect(spy).toHaveBeenCalledTimes(1);
	});

	it("runs lookups inside a view on the view's lane, not the pool", async () => {
		const { spy, txs } = fakeDb(pool(9, 0));
		const execute = vi.spyOn(db.dr, "execute");
		await withRecordFacts(filters, async () => {
			await executeLookup(sql`SELECT 1`);
			await executeAnalytics(sql`SELECT 2`);
		});
		expect(spy).toHaveBeenCalledTimes(1);
		expect(execute).not.toHaveBeenCalled();
		// 7 statements build the facts, then the lookup and the analytics query
		expect(txs[0].execute.mock.calls.length).toBe(9);
	});
});
