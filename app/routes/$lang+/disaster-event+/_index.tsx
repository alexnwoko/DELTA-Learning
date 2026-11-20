import { htmlTitle } from "~/utils/htmlmeta";
import { ViewContext } from "~/frontend/context";
import type { MetaFunction } from "react-router";
// Page title (WCAG 2.4.2; G6-fix, PD-DEC-103).
export const meta: MetaFunction = ({ params }) => {
	const ctx = new ViewContext({ lang: params.lang || "en" });
	return [
		{
			title: htmlTitle(
				ctx,
				ctx.t({ code: "disaster_events", msg: "Disaster events" }),
			),
		},
	];
};

export default function DisasterEventIndexRoute() {
	return null;
}
