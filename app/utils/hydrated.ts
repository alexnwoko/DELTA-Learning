/**
 * Marks the page as hydrated (<html data-hydrated="true">), set once React
 * has taken over the server-rendered page. Checks and tests wait for it, so
 * an unhydrated page, where clicks do nothing yet, is never read as broken
 * (release 20, PMO/ICT).
 */
export function markHydrated(doc: Pick<Document, "documentElement"> = document): void {
	doc.documentElement.dataset.hydrated = "true";
}
