import { authLoaderWithPerm } from "~/utils/auth";

import {
	disasterEventCreate,
	disasterEventUpdate,
	disasterEventIdByImportId,
} from "~/backend.server/models/event";

import { fieldsDefApi } from "~/frontend/events/disastereventform";

import { createAction } from "~/backend.server/handlers/form/csv_import";

import { ViewContext } from "~/frontend/context";
import { useActionData } from "react-router";

import { csvImportScreen } from "~/frontend/csv_import";

import { htmlTitle } from "~/utils/htmlmeta";
import type { MetaFunction } from "react-router";

// Page title (WCAG 2.4.2; G7 data-entry guardrails).
export const meta: MetaFunction = ({ params }) => {
	const ctx = new ViewContext({ lang: params.lang || "en" });
	return [
		{
			title: htmlTitle(
				ctx,
				`${ctx.t({ code: "common.csv_import", msg: "CSV import" })} - ${ctx.t({ code: "disaster_events", msg: "Disaster events" })}`,
			),
		},
	];
};

export const loader = authLoaderWithPerm("EditData", async () => {
	return {};
});

export const action = createAction({
	fieldsDef: async (ctx) => fieldsDefApi(ctx),
	create: disasterEventCreate,
	update: disasterEventUpdate,
	idByImportId: disasterEventIdByImportId,
});

export default function Screen() {
	const ad = useActionData<typeof action>();
	const ctx = new ViewContext();

	return csvImportScreen({
		ctx,
		actionData: ad,

		title: "Disaster events",
		apiBaseUrl: "/api/disaster-event",
		listUrl: "/disaster-event",
	});
}
