// Internal gap codes such as "(G-06)" stay in downloads and the data table,
// where they trace a figure to its rule; the screen shows the plain words
// only (change request tracker DI-02, SEC-04, item 9 of the UI list).
const GAP_CODE = /\s*\(G-\d+\)/g;

/** The sentence without its internal gap codes, for display. */
export function withoutGapCodes(text: string): string {
	return text.replace(GAP_CODE, "").replace(/\s+([.;,])/g, "$1").trim();
}
