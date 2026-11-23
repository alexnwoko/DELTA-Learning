// The hazard choices the Analysis page offers (PD-DEC-164, Alex
// 2026-11-23: "yes, hide hazards with no records"). Types, clusters and
// specific hazards with no record in scope are left out of the selects and
// the rail; the one selected stays, even at 0, so it can be seen and
// cleared. The Geoportal tree and the downloads are unchanged.
import type { HazardTree } from "~/frontend/geoportal/GeoFilterBar";

export interface HazardSelection {
	typeId?: string;
	clusterId?: string;
	hazardId?: string;
}

/** The tree without its empty nodes, and how many nodes were left out. */
export function hazardTreeWithRecords(
	tree: HazardTree,
	selected: HazardSelection | undefined,
): { tree: HazardTree; hidden: number } {
	const hazardCluster = selected?.hazardId
		? tree.hazards.find((h) => h.id === selected.hazardId)?.clusterId
		: undefined;
	const clusterId = selected?.clusterId ?? hazardCluster;
	const clusterType = clusterId ? tree.clusters.find((c) => c.id === clusterId)?.typeId : undefined;
	const typeId = selected?.typeId ?? clusterType;
	const keep = <T extends { id: string; recordCountSubtree: number }>(nodes: T[], chosen: string | undefined) =>
		nodes.filter((n) => n.recordCountSubtree > 0 || n.id === chosen);
	const types = keep(tree.types, typeId);
	const clusters = keep(tree.clusters, clusterId);
	const hazards = keep(tree.hazards, selected?.hazardId);
	const hidden =
		tree.types.length - types.length +
		(tree.clusters.length - clusters.length) +
		(tree.hazards.length - hazards.length);
	return { tree: { types, clusters, hazards }, hidden };
}
