// A per-process cache for the D1 Analysis dashboard loaders.
// The largest tenants take 10 to 20 seconds to compute a view (a dozen
// passes over 130,000 records); a reader switching tabs or filters back
// should not pay that twice. Entries are keyed by loader, the whole context
// (tenant, approval audience, provisional flag) and the query, so tenants
// and approval bases never share an entry. Concurrent callers share one
// computation; a failed computation is not cached.
//
// Every entry is reused for DASHBOARD_CACHE_TTL_MS. After that it is reused
// for up to DASHBOARD_CACHE_LONG_MS only while the tenant's data stamp
// (dataVersion.server.ts) is the one read when the entry was computed, so an
// unchanged archive stays fast and any save brings a fresh computation
// (PD-DEC-153). Without a stamp source the entry simply expires, as before.

/** How long a computed view is always reused. Figures may lag a save by this much. */
export const DASHBOARD_CACHE_TTL_MS = 10 * 60 * 1000;
/** How long a view is reused while its tenant's data is unchanged. */
export const DASHBOARD_CACHE_LONG_MS = 24 * 60 * 60 * 1000;
/** Upper bound on cached views per process; the least recently used goes first. */
export const DASHBOARD_CACHE_MAX_ENTRIES = 200;

type VersionSource = (countryAccountsId: string) => Promise<string | null>;
let versionOf: VersionSource | null = null;

/** Sets (or clears, with null) the per-tenant data stamp the cache checks. */
export function setDashboardVersionSource(fn: VersionSource | null): void {
	versionOf = fn;
}

interface Entry {
	at: number;
	value: Promise<unknown>;
	/** The tenant's data stamp read before the computation started. */
	version: Promise<string | null>;
}

const cache = new Map<string, Entry>();

/** The tenant a cache key belongs to: the first part's countryAccountsId. */
function tenantOf(parts: unknown[]): string | null {
	const first = parts[0] as { countryAccountsId?: unknown } | undefined;
	return typeof first?.countryAccountsId === "string"
		? first.countryAccountsId
		: null;
}

export function cachedDashboard<T>(
	loader: string,
	parts: unknown[],
	compute: () => Promise<T>,
	now: () => number = Date.now,
): Promise<T> {
	const key = `${loader}:${JSON.stringify(parts)}`;
	const tenant = tenantOf(parts);
	const hit = cache.get(key);
	if (hit && now() - hit.at < DASHBOARD_CACHE_TTL_MS) {
		touch(key, hit);
		return hit.value as Promise<T>;
	}
	const source = versionOf;
	if (hit && source && tenant && now() - hit.at < DASHBOARD_CACHE_LONG_MS) {
		return (async () => {
			const [before, current] = await Promise.all([
				hit.version,
				source(tenant).catch(() => null),
			]);
			const still = cache.get(key);
			if (still !== hit) return (still ?? start()).value as Promise<T>;
			if (before !== null && current !== null && before === current) {
				touch(key, hit);
				return hit.value as Promise<T>;
			}
			return start().value as Promise<T>;
		})();
	}
	return start().value as Promise<T>;

	function start(): Entry {
		const stamped = source && tenant;
		const version = stamped
			? source(tenant).catch(() => null)
			: Promise.resolve(null);
		// The stamp is read before the figures, so a save made while they are
		// computed changes the stamp and the entry is not reused past the TTL.
		const value = stamped ? version.then(() => compute()) : compute();
		const entry: Entry = { at: now(), value, version };
		cache.set(key, entry);
		value.catch(() => {
			if (cache.get(key) === entry) cache.delete(key);
		});
		while (cache.size > DASHBOARD_CACHE_MAX_ENTRIES) {
			cache.delete(cache.keys().next().value as string);
		}
		return entry;
	}
}

/** Moves a reused entry to the back, so the least recently used goes first. */
function touch(key: string, entry: Entry): void {
	cache.delete(key);
	cache.set(key, entry);
}

/** Drops cached views, for one tenant or all (tests, data loads). */
export function clearDashboardCache(countryAccountsId?: string): void {
	if (!countryAccountsId) {
		cache.clear();
		return;
	}
	for (const k of [...cache.keys()]) {
		if (k.includes(`"countryAccountsId":"${countryAccountsId}"`))
			cache.delete(k);
	}
}
