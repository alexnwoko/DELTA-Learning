// Saves human effects by location: one effect's grid at one place, or the
// record's "Category presence" choice for an effect (PD-DEC-172).
import { authActionWithPerm, authLoaderWithPerm } from "~/utils/auth";
import { ActionFunction, ActionFunctionArgs } from "react-router";
import { getCountryAccountsIdFromSession } from "~/utils/session";
import { dr } from "~/db.server";
import { disasterRecordsById } from "~/backend.server/models/disaster_record";
import { HumanEffectsTableFromString } from "~/frontend/human_effects/defs";
import {
	saveLocationGrid,
	setRecordPresenceChoice,
	LOCATION_TABLES,
} from "~/backend.server/models/human_effects/by_location";
import { emptyGrid, LocationGrid } from "~/frontend/human_effects/locationGrid";

export const loader = authLoaderWithPerm("EditData", async () => {
	return "use POST";
});

function cleanCells(v: unknown): Record<string, number> {
	const out: Record<string, number> = {};
	if (!v || typeof v !== "object") return out;
	for (const [k, n] of Object.entries(v as Record<string, unknown>)) {
		if (typeof n === "number" && isFinite(n) && /^[a-z]+\|[0-9+-]+$/.test(k)) {
			out[k] = n;
		}
	}
	return out;
}

function parseGrid(v: any): LocationGrid {
	const g = emptyGrid();
	if (!v || typeof v !== "object") return g;
	g.sexAge = cleanCells(v.sexAge);
	g.disab = cleanCells(v.disab);
	g.natPov = cleanCells(v.natPov);
	g.globPov = cleanCells(v.globPov);
	g.manualTotal =
		typeof v.manualTotal === "number" && isFinite(v.manualTotal)
			? v.manualTotal
			: null;
	return g;
}

export const action: ActionFunction = async (args: ActionFunctionArgs) => {
	const countryAccountsId = await getCountryAccountsIdFromSession(args.request);
	if (!countryAccountsId) {
		throw new Response("Unauthorized", { status: 401 });
	}
	return authActionWithPerm("EditData", async (actionArgs) => {
		const recordId = actionArgs.params.disRecId || "";
		const record = await disasterRecordsById(recordId, countryAccountsId);
		if (!record) {
			throw new Response("Not Found", { status: 404 });
		}
		let body: any;
		try {
			body = await actionArgs.request.json();
		} catch {
			return Response.json({ ok: false, error: "Invalid JSON" }, { status: 400 });
		}
		let table;
		try {
			table = HumanEffectsTableFromString(String(body?.table));
		} catch {
			return Response.json({ ok: false, error: "Invalid table" }, { status: 400 });
		}
		if (!LOCATION_TABLES.includes(table)) {
			return Response.json({ ok: false, error: "Invalid table" }, { status: 400 });
		}
		const presence =
			body?.presence === true ? true : body?.presence === false ? false : null;

		if (body?.op === "presence") {
			const recordPresence = await dr.transaction((tx) =>
				setRecordPresenceChoice(tx, recordId, table, presence),
			);
			return Response.json({ ok: true, recordPresence });
		}
		if (body?.op === "grid") {
			const divisionId =
				typeof body.divisionId === "string" && body.divisionId
					? body.divisionId
					: null;
			const asOf =
				typeof body.asOf === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.asOf)
					? body.asOf
					: null;
			const res = await dr.transaction((tx) =>
				saveLocationGrid(
					tx,
					recordId,
					table,
					divisionId,
					undefined,
					parseGrid(body.grid),
					asOf,
				),
			);
			return Response.json(res, { status: res.ok ? 200 : 400 });
		}
		return Response.json({ ok: false, error: "Unknown op" }, { status: 400 });
	})(args);
};
