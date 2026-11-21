import { authLoaderWithPerm } from "~/utils/auth";

import {
	hazardousEventUpdate,
	hazardousEventIdByImportId,
	hazardousEventCreate,
} from "~/backend.server/models/event";

import { fieldsDefApi } from "~/frontend/events/hazardeventform";

import { createAction } from "~/backend.server/handlers/form/csv_import";

import { csvImportScreen } from "~/frontend/csv_import";

import { ViewContext } from "~/frontend/context";
import { useActionData } from "react-router";

import { htmlTitle } from "~/utils/htmlmeta";
import type { MetaFunction } from "react-router";

// Page title (WCAG 2.4.2; G7 data-entry guardrails).
export const meta: MetaFunction = ({ params }) => {
	const ctx = new ViewContext({ lang: params.lang || "en" });
	return [
		{
			title: htmlTitle(
				ctx,
				`${ctx.t({ code: "common.csv_import", msg: "CSV import" })} - ${ctx.t({ code: "hazardous_events", msg: "Hazardous events" })}`,
			),
		},
	];
};

export const loader = authLoaderWithPerm("EditData", async () => {
	return {};
});

export const action = createAction({
	fieldsDef: async (ctx) => fieldsDefApi(ctx),
	create: hazardousEventCreate,
	update: hazardousEventUpdate,
	idByImportId: hazardousEventIdByImportId,
});

export default function Screen() {
	const ad = useActionData<typeof action>();
	const ctx = new ViewContext();

	return csvImportScreen({
		ctx,
		actionData: ad,
		title: "Hazardous events",
		apiBaseUrl: "/api/hazardous-event",
		listUrl: "/hazardous-event",
	});
}
