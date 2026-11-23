// Background warm-up of the default Analysis views (PD-DEC-153, Alex
// 2026-11-22: "Pre-load instead"). For every country with at least
// DASHBOARD_WARM_MIN_RECORDS records, it opens the default Disaster impact
// view, the way the Analysis route does, for the three audiences: public,
// signed-in and reviewer (provisional basis). The cache then holds them, and
// keeps them while the country's data is unchanged (dataVersion.server.ts),
// so the first reader does not wait for the computation.
//
// One view at a time, so a 2-core server keeps capacity for readers. A view
// already cached and unchanged costs only the data stamp read.
import { sql } from "drizzle-orm";
import { dr } from "~/db.server";
import { parseDeltaQuery } from "~/utils/deltaQuery";
import { basisIncludesProvisional, type ApprovalAudience } from "~/utils/approvalBasis";
import { InstanceSystemSettingRepository } from "~/db/queries/instanceSystemSettingRepository";
import { getTenantOutline } from "~/backend.server/models/geo/tenantExtent";
import { getImpactPageData } from "~/backend.server/models/analytics/dashboard/impactPage.server";
import { getSendaiSection } from "~/backend.server/models/analytics/dashboard/sendaiPanels.server";
import { getRecordsByApproval } from "~/backend.server/models/analytics/dashboard/recordsByApproval.server";
import { setDashboardVersionSource } from "~/backend.server/models/analytics/dashboard/dashboardCache.server";
import { tenantDataVersion } from "~/backend.server/models/analytics/dashboard/dataVersion.server";

/** Countries below this many records open fast enough without warm-up. */
export function warmMinRecords(env = process.env.DASHBOARD_WARM_MIN_RECORDS): number {
	const n = Number.parseInt(env ?? "", 10);
	return Number.isFinite(n) && n > 0 ? n : 20000;
}

/** Minutes between warm-up rounds. */
export const DASHBOARD_WARM_EVERY_MS = 10 * 60 * 1000;
/** First round after start, so the server finishes starting first. */
export const DASHBOARD_WARM_FIRST_MS = 60 * 1000;

/** The default view's basis for each warmed audience, as the route reads it from the URL. */
export const WARM_AUDIENCES: readonly { audience: ApprovalAudience; search: string }[] = [
	{ audience: "public", search: "" },
	{ audience: "signed-in", search: "" },
	{ audience: "reviewer-provisional", search: "basis=provisional" },
];

/** Countries large enough to warm, largest first. */
export async function tenantsToWarm(min = warmMinRecords()): Promise<string[]> {
	const res = await dr.execute(sql`
		SELECT "country_accounts_id" AS id FROM public."disaster_records"
		GROUP BY 1 HAVING count(*) >= ${min} ORDER BY count(*) DESC`);
	return res.rows.map((r) => String((r as { id: string }).id));
}

/** The country name the route puts in the context (settings, else the outline). */
async function tenantName(countryAccountsId: string): Promise<string | null> {
	const settings = await InstanceSystemSettingRepository.getByCountryAccountId(countryAccountsId);
	const name =
		// Same order as the route, which reads the settings kept in the session.
		((settings as { countryName?: string } | null)?.countryName) ||
		(await getTenantOutline(countryAccountsId)).name ||
		"";
	return name || null;
}

/** Opens the default Disaster impact view of one country for one audience. */
export async function warmView(countryAccountsId: string, audience: ApprovalAudience, search: string, name: string | null) {
	const { query } = parseDeltaQuery(new URLSearchParams(search));
	const ctx = {
		countryAccountsId,
		audience,
		tenantName: name,
		provisional: basisIncludesProvisional(audience),
	};
	const impact = await getImpactPageData(query, ctx);
	await getSendaiSection(query, ctx);
	if (query.scope.basis === "published") await getRecordsByApproval(query, ctx);
	return impact;
}

/** One round: every large country, every audience, one view at a time. */
export async function warmRound(log: (m: string) => void = console.log): Promise<void> {
	for (const ca of await tenantsToWarm()) {
		const name = await tenantName(ca);
		for (const { audience, search } of WARM_AUDIENCES) {
			const started = Date.now();
			try {
				await warmView(ca, audience, search, name);
			} catch (e) {
				log(`dashboard warm-up: ${ca} ${audience} failed: ${(e as Error).message}`);
				continue;
			}
			const ms = Date.now() - started;
			if (ms > 1000) log(`dashboard warm-up: ${ca} ${audience} ${(ms / 1000).toFixed(1)} s`);
		}
	}
}

let timer: ReturnType<typeof setTimeout> | null = null;
let running = false;

/**
 * Turns on the data stamp and starts the warm-up rounds. Off when
 * DASHBOARD_WARM=off, and off outside production unless DASHBOARD_WARM=on,
 * so tests and local runs never start background work.
 */
export function startDashboardWarmUp(env = process.env): boolean {
	const setting = env.DASHBOARD_WARM;
	const on = setting === "on" || (setting !== "off" && env.NODE_ENV === "production");
	if (!on || timer) return false;
	setDashboardVersionSource(tenantDataVersion);
	const tick = async () => {
		if (!running) {
			running = true;
			try {
				await warmRound();
			} catch (e) {
				console.log(`dashboard warm-up round failed: ${(e as Error).message}`);
			} finally {
				running = false;
			}
		}
		timer = setTimeout(tick, DASHBOARD_WARM_EVERY_MS);
		timer.unref?.();
	};
	timer = setTimeout(tick, DASHBOARD_WARM_FIRST_MS);
	timer.unref?.();
	return true;
}

/** Stops the rounds (shutdown, tests). */
export function stopDashboardWarmUp(): void {
	if (timer) clearTimeout(timer);
	timer = null;
	setDashboardVersionSource(null);
}
