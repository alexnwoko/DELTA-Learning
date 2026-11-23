import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
	cachedDashboard,
	clearDashboardCache,
	DASHBOARD_CACHE_LONG_MS,
	DASHBOARD_CACHE_TTL_MS,
	setDashboardVersionSource,
} from "~/backend.server/models/analytics/dashboard/dashboardCache.server";

const ctxA = { countryAccountsId: "a", audience: "public" };
const ctxB = { countryAccountsId: "b", audience: "public" };

describe("cachedDashboard", () => {
	beforeEach(() => clearDashboardCache());

	it("reuses a view within the TTL and recomputes after it", async () => {
		let t = 0;
		let n = 0;
		const run = () =>
			cachedDashboard(
				"x",
				[ctxA, {}],
				async () => ++n,
				() => t,
			);
		expect(await run()).toBe(1);
		t = DASHBOARD_CACHE_TTL_MS - 1;
		expect(await run()).toBe(1);
		t = DASHBOARD_CACHE_TTL_MS + 1;
		expect(await run()).toBe(2);
	});

	it("never shares an entry across tenants, audiences or queries", async () => {
		let n = 0;
		const f = async () => ++n;
		await cachedDashboard("x", [ctxA, {}], f);
		await cachedDashboard("x", [ctxB, {}], f);
		await cachedDashboard("x", [{ ...ctxA, audience: "signed-in" }, {}], f);
		await cachedDashboard("x", [ctxA, { measure: "deaths" }], f);
		await cachedDashboard("y", [ctxA, {}], f);
		expect(n).toBe(5);
	});

	it("shares one computation between concurrent callers", async () => {
		let n = 0;
		const f = () => new Promise<number>((r) => setTimeout(() => r(++n), 5));
		const [a, b] = await Promise.all([
			cachedDashboard("x", [ctxA, {}], f),
			cachedDashboard("x", [ctxA, {}], f),
		]);
		expect([a, b, n]).toEqual([1, 1, 1]);
	});

	it("does not keep a failed computation", async () => {
		await expect(
			cachedDashboard("x", [ctxA, {}], async () => {
				throw new Error("boom");
			}),
		).rejects.toThrow("boom");
		await new Promise((r) => setTimeout(r, 0));
		expect(await cachedDashboard("x", [ctxA, {}], async () => 7)).toBe(7);
	});

	it("clears one tenant's views only", async () => {
		let n = 0;
		const f = async () => ++n;
		await cachedDashboard("x", [ctxA, {}], f);
		await cachedDashboard("x", [ctxB, {}], f);
		clearDashboardCache("a");
		await cachedDashboard("x", [ctxA, {}], f);
		await cachedDashboard("x", [ctxB, {}], f);
		expect(n).toBe(3);
	});
});

// PD-DEC-153: past the TTL, a view is reused only while its tenant's data
// stamp is unchanged, for up to DASHBOARD_CACHE_LONG_MS.
describe("cachedDashboard with a data stamp", () => {
	const stamps: Record<string, string | null> = {};
	beforeEach(() => {
		clearDashboardCache();
		stamps.a = "v1";
		stamps.b = "w1";
		setDashboardVersionSource(async (ca) => stamps[ca] ?? null);
	});
	afterEach(() => setDashboardVersionSource(null));

	const runner = () => {
		let n = 0;
		let t = 0;
		const run = (ctx = ctxA) => cachedDashboard("x", [ctx, {}], async () => ++n, () => t);
		return { run, at: (ms: number) => (t = ms), count: () => n };
	};

	it("keeps a view past the TTL while the data is unchanged", async () => {
		const r = runner();
		expect(await r.run()).toBe(1);
		r.at(DASHBOARD_CACHE_TTL_MS + 1);
		expect(await r.run()).toBe(1);
		r.at(DASHBOARD_CACHE_LONG_MS - 1);
		expect(await r.run()).toBe(1);
	});

	it("recomputes past the TTL once the data has changed", async () => {
		const r = runner();
		await r.run();
		stamps.a = "v2";
		r.at(DASHBOARD_CACHE_TTL_MS - 1);
		expect(await r.run()).toBe(1); // within the TTL, as before
		r.at(DASHBOARD_CACHE_TTL_MS + 1);
		expect(await r.run()).toBe(2);
	});

	it("looks only at the view's own tenant", async () => {
		const r = runner();
		await r.run(ctxA);
		stamps.b = "w2";
		r.at(DASHBOARD_CACHE_TTL_MS + 1);
		expect(await r.run(ctxA)).toBe(1);
	});

	it("recomputes after the long limit even when unchanged", async () => {
		const r = runner();
		await r.run();
		r.at(DASHBOARD_CACHE_LONG_MS + 1);
		expect(await r.run()).toBe(2);
	});

	it("never reuses past the TTL when the stamp cannot be read", async () => {
		const r = runner();
		stamps.a = null;
		await r.run();
		r.at(DASHBOARD_CACHE_TTL_MS + 1);
		expect(await r.run()).toBe(2);
	});

	it("reads the stamp before computing, so a save during the computation counts", async () => {
		let n = 0;
		let t = 0;
		const run = () =>
			cachedDashboard("x", [ctxA, {}], async () => {
				stamps.a = "saved-meanwhile";
				return ++n;
			}, () => t);
		await run();
		t = DASHBOARD_CACHE_TTL_MS + 1;
		expect(await run()).toBe(2);
	});
});
