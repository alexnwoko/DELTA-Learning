// A cheap "has this country's data changed?" stamp for the Analysis cache
// (PD-DEC-153). A cached view older than the normal lifetime is reused only
// while the stamp is the same as when the view was computed.
//
// The stamp has two parts:
// - the country's records: how many there are and the latest created and
//   updated times (every record save, approval and import sets updated_at);
// - every insert, update and delete in the tables the dashboard reads under
//   a record (human effects, damage, losses, links to divisions, events),
//   counted by PostgreSQL for the whole database (pg_stat_user_tables).
//   Those tables carry no country column, so a change for any country
//   counts; the view is then recomputed, never served stale.
import { sql } from "drizzle-orm";
import { dr } from "~/db.server";

/** Tables whose rows change a view without touching disaster_records.updated_at. */
export const VERSION_CHILD_TABLES = [
	"human_category_presence",
	"human_dsg",
	"deaths",
	"injured",
	"missing",
	"affected",
	"displaced",
	"damages",
	"losses",
	"disruption",
	"disaster_records_division",
	"sector_disaster_records_relation",
	"disaster_event",
	"hazardous_event",
	"division",
] as const;

/** How long one stamp is reused before it is read again. */
export const DATA_VERSION_MEMO_MS = 30 * 1000;

const memo = new Map<string, { at: number; value: Promise<string | null> }>();

/** The stamp for one country, or null when it cannot be read (no reuse then). */
export function tenantDataVersion(
	countryAccountsId: string,
	now: () => number = Date.now,
): Promise<string | null> {
	const hit = memo.get(countryAccountsId);
	if (hit && now() - hit.at < DATA_VERSION_MEMO_MS) return hit.value;
	const value = readVersion(countryAccountsId).catch(() => null);
	memo.set(countryAccountsId, { at: now(), value });
	return value;
}

/** Forgets the stamps (tests). */
export function clearDataVersionMemo(): void {
	memo.clear();
}

async function readVersion(countryAccountsId: string): Promise<string | null> {
	const names = sql.join(
		VERSION_CHILD_TABLES.map((t) => sql`${t}`),
		sql`, `,
	);
	const res = await dr.execute(sql`
		SELECT
			(SELECT count(*)::text || ':' || COALESCE(max(r."updated_at")::text, '-')
				|| ':' || COALESCE(max(r."created_at")::text, '-')
			 FROM public."disaster_records" r
			 WHERE r."country_accounts_id" = ${countryAccountsId}) AS records,
			(SELECT COALESCE(sum(s.n_tup_ins + s.n_tup_upd + s.n_tup_del), 0)::text
			 FROM pg_stat_user_tables s
			 WHERE s.schemaname = 'public' AND s.relname IN (${names})) AS children`);
	const row = res.rows[0] as { records?: string; children?: string } | undefined;
	if (!row?.records || row.children === undefined) return null;
	return `${row.records}|${row.children}`;
}
