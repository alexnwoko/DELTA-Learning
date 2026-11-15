import { drizzle, NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool, type PoolConfig } from "pg";

import * as schema from "~/drizzle/schema";

export type Dr = NodePgDatabase<typeof schema> & { $client: any };

export type Tx =
	| (Parameters<(typeof dr)["transaction"]>[0] extends (tx: infer T) => any
			? T
			: never)
	| Dr;

export let dr: Dr;
let pool: any;

/** Default number of pooled connections (node-postgres default). */
export const DB_POOL_MAX_DEFAULT = 10;
/**
 * Default time a request waits for a free connection before it fails. Longer
 * than the slowest cold dashboard view on the largest countries (10 to 20 s).
 */
export const DB_POOL_WAIT_MS_DEFAULT = 30_000;
/** Idle connections are closed after this long. */
export const DB_POOL_IDLE_MS = 30_000;

function positiveInt(v: string | undefined, fallback: number): number {
	const n = Number(v);
	return Number.isInteger(n) && n > 0 ? n : fallback;
}

/**
 * Pool settings from the environment: DB_POOL_MAX connections, and
 * DB_POOL_WAIT_MS as the longest a request waits for one. A request that
 * waits longer fails with an error (an error response) instead of hanging.
 */
export function poolConfigFromEnv(
	env: Record<string, string | undefined> = process.env,
): PoolConfig {
	return {
		connectionString: env.DATABASE_URL,
		max: positiveInt(env.DB_POOL_MAX, DB_POOL_MAX_DEFAULT),
		connectionTimeoutMillis: positiveInt(
			env.DB_POOL_WAIT_MS,
			DB_POOL_WAIT_MS_DEFAULT,
		),
		idleTimeoutMillis: DB_POOL_IDLE_MS,
	};
}

export function initDB() {
	if (!process.env.DATABASE_URL) {
		throw "DATABASE_URL missing";
	}
	pool = new Pool(poolConfigFromEnv());
	// An idle connection that drops (for example on a database restart) must
	// not crash the process; the pool replaces it on the next request.
	pool.on("error", (err: Error) => {
		console.error("database pool: idle connection error", err.message);
	});
	dr = drizzle({ client: pool, logger: false, schema });
	if (!dr) {
		throw "failed to init database";
	}
}

export async function endDB() {
	await pool.end();
}

export async function testDbConnection() {
	pool = dr.$client;

	try {
		const client = await pool.connect();
		await client.query("SELECT NOW()");
		// const res = await client.query('SELECT NOW()');
		// console.log('Database connected:', res.rows[0]);
		await client.end();
		return true;
	} catch (err) {
		// console.error('Database connection failed:', err);
		return false;
	}
}
