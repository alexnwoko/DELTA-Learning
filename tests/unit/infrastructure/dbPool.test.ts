import { describe, expect, it } from "vitest";
import { EventEmitter } from "node:events";
import { Pool } from "pg";
import {
	DB_POOL_MAX_DEFAULT,
	DB_POOL_WAIT_MS_DEFAULT,
	poolConfigFromEnv,
} from "~/db.server";

// pg calls the real "~/db.server" (the test setup only swaps `dr`).

describe("poolConfigFromEnv", () => {
	it("uses defaults when the variables are unset or invalid", () => {
		const c = poolConfigFromEnv({ DATABASE_URL: "postgres://x/y" });
		expect(c.max).toBe(DB_POOL_MAX_DEFAULT);
		expect(c.connectionTimeoutMillis).toBe(DB_POOL_WAIT_MS_DEFAULT);
		expect(c.idleTimeoutMillis).toBeGreaterThan(0);
		const bad = poolConfigFromEnv({ DB_POOL_MAX: "-3", DB_POOL_WAIT_MS: "x" });
		expect(bad.max).toBe(DB_POOL_MAX_DEFAULT);
		expect(bad.connectionTimeoutMillis).toBe(DB_POOL_WAIT_MS_DEFAULT);
	});

	it("reads DB_POOL_MAX and DB_POOL_WAIT_MS", () => {
		const c = poolConfigFromEnv({ DB_POOL_MAX: "4", DB_POOL_WAIT_MS: "2500" });
		expect(c.max).toBe(4);
		expect(c.connectionTimeoutMillis).toBe(2500);
	});
});

/** A pg client that connects at once and never talks to a server. */
class FakeClient extends EventEmitter {
	connect(cb?: (err?: Error) => void) {
		if (cb) return void setImmediate(() => cb());
		return Promise.resolve();
	}
	query() {
		return Promise.resolve({ rows: [] });
	}
	end(cb?: () => void) {
		if (cb) return void cb();
		return Promise.resolve();
	}
}

describe("pool wait limit", () => {
	it("fails a request that waits longer than DB_POOL_WAIT_MS", async () => {
		const p = new Pool({
			...poolConfigFromEnv({ DB_POOL_MAX: "1", DB_POOL_WAIT_MS: "100" }),
			Client: FakeClient as never,
		});
		const held = await p.connect();
		const started = Date.now();
		await expect(p.connect()).rejects.toThrow(/timeout/i);
		expect(Date.now() - started).toBeGreaterThanOrEqual(90);
		expect(Date.now() - started).toBeLessThan(2000);
		held.release();
		// once released, the next request gets the connection
		const next = await p.connect();
		next.release();
		await p.end();
	});
});
