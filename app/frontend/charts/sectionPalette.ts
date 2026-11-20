// Chart colours by page section (Alex, 2026-10-18: "every chart should use
// the colour scheme assigned to its section"; a trial, may change). Each
// ramp runs light to dark, index for index with the old data ramps, so a
// chart's series keep their relative weight. Hex values, not CSS variables,
// so a downloaded SVG or PNG keeps its colours. Hazard identity colours
// stay on the rail (NFR-094); value-state marks keep STATE_ENCODING.


/** Main dashboard: tint, border, accent, icon blue, ink. */
// ICT design guardrails step G4 (DESIGN.md "Charts"; PD-DEC-86 D28 keeps
// hazard identity, value states, the map quantity ramps and the empty-cell
// mark). Chart series take ICT's magnitude ramp and accent, in hex as ICT
// gives them, so a downloaded SVG or PNG keeps its colours (ICT Q-13).
const ICT_MAGNITUDE: readonly string[] = ["#cde2fb", "#86b6ef", "#3987e5", "#256abf", "#104281"];
const ICT_ACCENT = "#2D6FA3";

export const DASHBOARD_RAMP: readonly string[] = ICT_MAGNITUDE;
/** Sendai section: tint, border, accent, mark, ink. */
export const SFM_RAMP: readonly string[] = ICT_MAGNITUDE;

/** A single-series bar or dot: 3:1 or more on white (WCAG 1.4.11). */
export const DASHBOARD_BAR = ICT_ACCENT; // ICT accent
export const SFM_BAR = ICT_ACCENT;
