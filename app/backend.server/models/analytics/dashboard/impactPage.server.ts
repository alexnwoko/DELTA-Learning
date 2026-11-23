// The Disaster impact view's server reads, in one place, so the Analysis
// route and the background warm-up (dashboardWarm.server.ts) ask the cache
// for exactly the same entries (PD-DEC-153).
import type { DeltaQuery } from "~/utils/deltaQuery";
import {
	getImpactPanels1to4,
	type ImpactPanelsContext,
} from "~/backend.server/models/analytics/dashboard/impactPanels.server";
import {
	getImpactMap,
	getImpactPanels5to16,
} from "~/backend.server/models/analytics/dashboard/impactPanels5to16.server";
import { getImpactSources } from "~/backend.server/models/analytics/dashboard/impactSources.server";
import { getHazardMonth } from "~/backend.server/models/analytics/dashboard/hazardMonth.server";
import { getEstimatedDisaggregation } from "~/backend.server/models/analytics/dashboard/estimatedDisaggregation.server";
import { getCostPanels } from "~/backend.server/models/analytics/dashboard/costPanels.server";

export function getImpactPageData(query: DeltaQuery, ctx: ImpactPanelsContext) {
	return Promise.all([
		getImpactPanels1to4(query, ctx),
		getImpactPanels5to16(query, ctx),
		getImpactMap(query, ctx),
		// DI-18 Reporting sources (Analytics fe24a633).
		getImpactSources(query, ctx),
		// Hazard by month, records (Alex, 2026-10-19; Analytics 0071b980).
		getHazardMonth(query, ctx, "disaster_record"),
		// Estimated sex and age split (Analytics 40a0d72b).
		getEstimatedDisaggregation(query, ctx),
		// Disaster cost (Alex, 2026-10-22; Analytics 4b91b9ad, 183fbf12).
		getCostPanels(query, ctx),
	]);
}
