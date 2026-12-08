// Main page for editing human direct effects data for a disaster record.
// Displays editable table with disaggregation columns for each effect type.
// See _docs/human-direct-effects.md for overview.
import { authLoaderWithPerm } from "~/utils/auth";
import { MainContainer } from "~/frontend/container";
import { Table } from "~/frontend/editabletable/view";
import { validateTotalGroup } from "~/frontend/editabletable/data";
import { useLoaderData } from "react-router";
import {
	getHumanEffectTableDefs,
	HumanEffectsTableFromString,
} from "~/frontend/human_effects/defs";
import { Form, useSubmit, useFetcher } from "react-router";
import { loadData } from "~/backend.server/handlers/human_effects";
import {
	categoryPresenceSet,
	defsForTable,
} from "~/backend.server/models/human_effects";
import { dr } from "~/db.server";
import { useEffect, useRef } from "react";
import { getCountryAccountsIdFromSession } from "~/utils/session";

import { ViewContext } from "~/frontend/context";

import { LangLink } from "~/utils/link";
import { disasterRecordsById } from "~/backend.server/models/disaster_record";
import { BackendContext } from "~/backend.server/context";
import { Toast } from "primereact/toast";
import {
	footprintLocations,
	loadByLocation,
} from "~/backend.server/models/human_effects/by_location";
import { LocationEntry } from "~/frontend/human_effects/LocationEntry";

import { htmlTitle } from "~/utils/htmlmeta";
import type { MetaFunction } from "react-router";

// Page title (WCAG 2.4.2; G7 data-entry guardrails).
export const meta: MetaFunction = ({ params }) => {
	const ctx = new ViewContext({ lang: params.lang || "en" });
	return [
		{
			title: htmlTitle(
				ctx,
				`${ctx.t({ code: "human_effects", msg: "Human effects" })} - ${ctx.t({ code: "disaster_records", msg: "Disaster impacts" })}`,
			),
		},
	];
};

export const loader = authLoaderWithPerm("EditData", async (args) => {
	const ctx = new BackendContext(args);
	const { request, params } = args;
	const countryAccountsId = await getCountryAccountsIdFromSession(request);

	if (!countryAccountsId) {
		throw new Response("Unauthorized", { status: 401 });
	}

	let recordId = params.disRecId || "";
	let url = new URL(request.url);
	let tblStr = url.searchParams.get("tbl") || "";

	// Tenant check for disaster record
	const record = await disasterRecordsById(recordId, countryAccountsId);

	if (!record) {
		throw new Response("Unauthorized", { status: 401 });
	}

	// The entry by location is the default (PD-DEC-172). The earlier table
	// stays at ?view=table for breakdowns the grid does not show.
	if (url.searchParams.get("view") !== "table") {
		const fp = await footprintLocations(dr, recordId, ctx.lang);
		const effects = await loadByLocation(
			dr,
			recordId,
			fp.map((l) => l.divisionId),
		);
		// ?loc=<division id> or ?loc=none opens that place's tab (PD-DEC-174).
		const loc = url.searchParams.get("loc");
		return {
			view: "location" as const,
			recordId,
			locations: fp,
			effects,
			initialDivisionId: loc === null ? undefined : loc === "none" ? null : loc,
		};
	}

	return {
		view: "table" as const,
		...(await loadData(ctx, recordId, tblStr, countryAccountsId)),
	};
});

export const action = authLoaderWithPerm("EditData", async (actionArgs) => {
	const ctx = new BackendContext(actionArgs);
	let { params, request } = actionArgs;
	let recordId = params.disRecId;
	const countryAccountsId = await getCountryAccountsIdFromSession(request);

	if (!recordId) {
		throw new Error("no record id");
	}
	let formData = await request.formData();
	let tblIdStr = String(formData.get("tblId"));
	let tblId = HumanEffectsTableFromString(tblIdStr);

	let data: Record<string, boolean> = {};
	for (let [k, v] of formData.entries()) {
		if (k == "tblId") {
			continue;
		}
		if (v == "1") {
			data[k] = true;
		} else if (v == "0") {
			data[k] = false;
		}
	}
	let defs = await defsForTable(ctx, dr, tblId, countryAccountsId);
	await categoryPresenceSet(dr, recordId, tblId, defs, data);
	return null;
});

export default function Screen() {
	const ld0 = useLoaderData<typeof loader>();
	if (ld0.view === "location") return <ByLocationScreen ld={ld0} />;
	return <TableScreen />;
}

function ByLocationScreen(props: { ld: any }) {
	const { ld } = props;
	const ctx = new ViewContext();
	const labels = new Map(
		getHumanEffectTableDefs(ctx).map((d) => [d.id as string, d.label]),
	);
	const locations = [
		...ld.locations.map((l: any) => ({
			divisionId: l.divisionId,
			name: l.parentName ? `${l.name} (${l.parentName})` : l.name,
		})),
		{
			divisionId: null,
			name: ctx.t({
				code: "he_loc.location_not_specified",
				msg: "Location not specified",
			}),
		},
	];
	const effects = ld.effects.map((e: any) => ({
		...e,
		label:
			e.table === "Affected"
				? ctx.t({ code: "he_loc.affected_direct", msg: "Affected (directly)" })
				: (labels.get(e.table) ?? e.table),
		asOf: e.table === "Missing",
	}));
	return (
		<MainContainer
			title={ctx.t({ code: "human_effects", msg: "Human effects" })}
		>
			<LangLink
				lang={ctx.lang}
				to={"/disaster-record/edit/" + ld.recordId}
				className="text-accent hover:text-accent-hover underline mb-4 inline-block"
			>
				{ctx.t({
					code: "common.back_to_disaster_record",
					msg: "Back to disaster impact",
				})}
			</LangLink>
			{ld.locations.length === 0 && (
				<p className="he-loc-note">
					{ctx.t({
						code: "he_loc.no_footprint",
						msg: "This record has no geographic levels in its spatial footprint yet. Add locations on the record page to enter human effects by location; until then figures go under Location not specified.",
					})}
				</p>
			)}
			<LocationEntry
				ctx={ctx}
				locations={locations}
				effects={effects}
				saveUrl={"./human-effects/location-save"}
				initialDivisionId={ld.initialDivisionId}
			/>
			<p className="mt-4">
				<LangLink
					lang={ctx.lang}
					to={`/disaster-record/edit-sub/${ld.recordId}/human-effects?view=table`}
					className="text-accent hover:text-accent-hover underline"
				>
					{ctx.t({
						code: "he_loc.table_view",
						msg: "Earlier table view (all breakdowns, CSV import and export)",
					})}
				</LangLink>
			</p>
		</MainContainer>
	);
}

function TableScreen() {
	const ld = useLoaderData<typeof loader>() as any;
	const ctx = new ViewContext();
	const toast = useRef<Toast>(null);

	const fetcher = useFetcher<typeof loader>();
	const data = fetcher.data || ld;

	useEffect(() => {
		const vtg = validateTotalGroup(data.totalGroupFlags, data.defs);
		if (vtg.error) {
			toast.current?.show({
				severity: "error",
				detail: vtg.error.message,
				life: 5000,
			});
		}
	}, [data.totalGroupFlags, data.defs]);

	let submit = useSubmit();

	return (
		<MainContainer
			title={ctx.t({ code: "human_effects", msg: "Human effects" })}
		>
			<Toast ref={toast} position="top-center" />
			<LangLink
				lang={ctx.lang}
				to={"/disaster-record/edit/" + ld.recordId}
				className="text-accent hover:text-accent-hover underline mb-4 inline-block"
			>
				{ctx.t({
					code: "common.back_to_disaster_record",
					msg: "Back to disaster impact",
				})}
			</LangLink>
			<div className="font-bold">{data.tbl.label}</div>
			<Form>
				<select
					name="tbl"
					aria-label={ctx.t({ code: "human_effects", msg: "Human effects" })}
					className="border border-gray-300 rounded-md px-3 py-2 mb-2 inline-block"
					value={data.tblId}
					onChange={(e) => {
						submit(
							{ tbl: e.target.value },
							{
								replace: true,
							},
						);
					}}
				>
					{getHumanEffectTableDefs(ctx).map((def) => (
						<option key={def.id} value={def.id}>
							{def.label}
						</option>
					))}
				</select>
			</Form>
			<Table
				ctx={ctx}
				recordId={data.recordId}
				table={data.tblId}
				initialIds={data.ids}
				initialData={data.data}
				initialTotalGroup={data.totalGroupFlags}
				defs={data.defs}
				categoryPresence={data.categoryPresence}
			/>
		</MainContainer>
	);
}
