// Map M0 on Disaster impact (Alex, 2026-10-17): each level-1 division is
// shaded by the number of deaths, and two rounded bars stand on it for
// dwellings destroyed and damaged, never added. MapChart draws it in its
// layered mode; this component turns the loader's payload into map areas
// and says in words what the map cannot show: divisions with no shape,
// records with no division, and records counted in several divisions.
// The figures are sub-national, so no Sendai indicator code appears
// (TR-060, FR-AN-009).
import { Button, Disclosure, DisclosurePanel } from "react-aria-components";
import MapChart, { type MapChartArea } from "~/components/MapChart";
import type { ViewContext } from "~/frontend/context";
import type { PanelCell } from "~/utils/dashboard/impactPanels";
import type { ImpactMapArea, ImpactMapPayload } from "~/utils/dashboard/impactMap";
import type { MapScopeQuery } from "~/utils/mapState";
import type { DashboardMapLayers } from "../mapLayers";
import { ShadedTable } from "../blocks";
import { DASHBOARD_RAMP } from "~/frontend/charts/sectionPalette";

const known = (c: PanelCell) => c.valueState === "reported" || c.valueState === "zero_confirmed";

/** A payload area as a MapChart area: deaths shade it. */
export function toMapArea(area: ImpactMapArea): MapChartArea {
	return {
		name: area.name,
		geojson: area.geojson,
		total: known(area.deaths) ? area.deaths.value : null,
		valueState: area.deaths.valueState,
		recordsReported: area.deaths.recordsReported,
		recordsZeroConfirmed: area.deaths.recordsZeroConfirmed,
		recordsTotal: area.deaths.recordsTotal,
		recordsFlagged: area.deaths.recordsFlagged,
		labelPoint: area.labelPoint,
		// No dwelling bars on the map (change request tracker, 2026-11-19): deaths shade it.
		parts: [],
	};
}

export interface ImpactMapProps {
	ctx: ViewContext;
	map: ImpactMapPayload;
	scope: MapScopeQuery;
	/** Selecting an area sets the place filter for the whole page (brief section 2). */
	onSelectDivision?: (divisionId: string) => void;
	/** Basemap and country boundary layers, from the route loader. */
	layers?: DashboardMapLayers;
}

export function ImpactMap({ ctx, map, scope, onSelectDivision, layers }: ImpactMapProps) {
	const t = ctx.t;
	const drawn = map.areas.filter((a) => a.geojson !== null);
	const deathsLabel = t({ code: "dashboard.map_deaths", msg: "Number of deaths" });

	return (
		<figure className="m-0 flex flex-col gap-2 p-3">
			<div className="h-[320px] min-h-[260px]">
				<MapChart
					quietNoData
					ctx={ctx}
					id="dashboard-m0"
					dataSource={drawn.map((a) => toMapArea(a))}
					legendTitle={deathsLabel}
					measureFamily="people"
					// The dashboard palette (Alex, 2026-10-18), a module-level constant.
					ramp={DASHBOARD_RAMP}
					scope={scope}
					// The map reports the index among the drawn areas.
					onAreaClick={onSelectDivision ? (i) => onSelectDivision(drawn[i].divisionId) : undefined}
					notApplied={map.meta.notApplied}
					basemaps={layers?.basemaps}
					boundaries={layers?.boundaries}
				/>
			</div>
			{/* No notes on the map (change request tracker, 2026-11-19); the table keeps the figures. */}
			{/* The table is the map's accessible alternative and prints open. */}
			<Disclosure data-print="expand">
				<Button
					slot="trigger"
					data-print="hide"
					className="text-sm text-brand-interactive underline data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-brand-focus-ring"
				>
					{t({ code: "dashboard.map_table", msg: "Map data as a table" })}
				</Button>
				<DisclosurePanel>
					<ShadedTable
						complete
						ctx={ctx}
						caption={t({ code: "dashboard.map_table", msg: "Map data as a table" })}
						rowHeader={t({ code: "dashboard.division", msg: "Division" })}
						columns={[deathsLabel]}
						rows={map.areas.map((a) => ({
							key: a.divisionId,
							label: a.name,
							cells: [a.deaths],
						}))}
						order="first"
						normalise="column"
					/>
				</DisclosurePanel>
			</Disclosure>
		</figure>
	);
}

export default ImpactMap;
