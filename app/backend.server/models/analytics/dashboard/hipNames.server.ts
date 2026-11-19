// HIPs hazard and cluster names, shared by the dashboard loaders that show
// rows by specific hazard (Hazard by month, the hazard ranking).

import { sql } from "drizzle-orm";
import { rows } from "~/backend.server/models/analytics/dashboard/impactPanels5to16.server";

export interface HazardNames {
	hazards: Map<string, { label: string; cluster: string }>;
	clusters: Map<string, { label: string; typeId: string | null }>;
}

export async function hazardNames(): Promise<HazardNames> {
	const [hz, cl] = await Promise.all([
		rows(
			sql`SELECT "id"::text AS id, "name_en" AS name, "cluster_id"::text AS cluster FROM "hip_hazard"`,
		),
		rows(
			sql`SELECT "id"::text AS id, "name_en" AS name, "type_id"::text AS type_id FROM "hip_cluster"`,
		),
	]);
	return {
		hazards: new Map(
			hz.map((r) => [
				r.id as string,
				{ label: r.name as string, cluster: r.cluster as string },
			]),
		),
		clusters: new Map(
			cl.map((r) => [
				r.id as string,
				{
					label: r.name as string,
					typeId: (r.type_id as string | null) ?? null,
				},
			]),
		),
	};
}
