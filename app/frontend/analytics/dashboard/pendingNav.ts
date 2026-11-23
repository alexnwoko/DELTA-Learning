// A move made while another is still loading (release 20, PMO): the menu
// sends the reader to a view, and until its loader answers the old page is
// on screen. A move built from the old page's data (a date field
// committing on blur, a view shortcut) would undo the menu's choice. Moves
// are applied on top of the page that is loading instead.
import { parseDeltaQuery, type DeltaQuery } from "~/utils/deltaQuery";
import { sfmFromSearch, viewFromSearch, type DashboardView } from "./views";

export interface DashboardState {
	query: DeltaQuery;
	view: DashboardView;
	sfm: boolean;
}

/** The state a URL search asks for (the same reading as the loader). */
export function stateFromSearch(search: string): DashboardState {
	const params = new URLSearchParams(search);
	const { query } = parseDeltaQuery(params);
	return { query, view: viewFromSearch(params, query), sfm: sfmFromSearch(params) };
}

/**
 * The state a move should set. `next` is what the caller built from the page
 * on screen (`shown`); with a navigation loading (`pending`), each part the
 * caller did not change comes from the page that is loading, so only the
 * caller's own change is applied on top of it.
 */
export function rebaseOnPending(
	next: DashboardState,
	shown: DashboardState,
	pending: DashboardState | null,
): DashboardState {
	if (!pending) return next;
	return {
		query: next.query !== shown.query ? next.query : pending.query,
		view: next.view !== shown.view ? next.view : pending.view,
		sfm: next.sfm !== shown.sfm ? next.sfm : pending.sfm,
	};
}
