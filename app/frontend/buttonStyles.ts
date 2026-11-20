// One control style for the Analysis page (FE-Proposal-03, Alex 2026-10-19):
// 8 px radius, 40 px high, bold blue text, a tint fill and a #0095fd
// border on hover (data.dashboard.hover, the same in every theme), the light blue fill when pressed, and the brand focus ring. The
// 14 px root makes min-h-10 only 35 px, so heights are in px.
export const FOCUS_RING =
	"outline-none data-[focus-visible]:outline data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-brand-focus-ring focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-focus-ring";

// ICT design guardrails step G4 (DESIGN.md "Button"; PD-DEC-86): secondary
// button 32 px high (28 compact), 0 12 px padding with 2 px extra at the
// bottom, radius-md, 14/400, surface fill, control-border edge, inset on hover.
const SECONDARY_BASE =
	"inline-flex items-center justify-center gap-2 rounded-md border border-control bg-surface px-3 pb-[2px] text-[14px] font-normal text-fg no-underline data-[hovered]:bg-inset hover:bg-inset data-[pressed]:bg-inset";

/** Header and panel buttons: 32 px high. */
export const SECONDARY_BUTTON = `${SECONDARY_BASE} h-[32px] ${FOCUS_RING}`;

/** Compact buttons inside cards (Download): 28 px high, past WCAG 2.5.8. */
export const SECONDARY_BUTTON_SM = `${SECONDARY_BASE} h-[28px] ${FOCUS_RING}`;
