// A table or chart wider than its card scrolls sideways inside a region that
// keyboard users can reach (WCAG 2.1.1, axe rule scrollable-region-focusable;
// PD-DEC-103): each wrapper has role="region", the chart's title as its name
// and tabIndex 0, so arrow keys scroll it once it has focus.

/** The visible focus ring on a focused scroll region (same ring as buttons). */
export const SCROLL_REGION_FOCUS =
	"focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-focus-ring";
