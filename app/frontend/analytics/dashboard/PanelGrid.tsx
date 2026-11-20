// The panel grid of the D1 dashboard: two columns on wide screens, one on
// phones and on paper. Panels 1 to 12 show; 13 to 16 wait under "Show
// more", and print open. A panel with no data keeps its own frame with the
// reason. There is no list of unbuilt features on the page (Features Coming
// Soon removed, Alex, 2026-11-20).
import { useId } from "react";
import { Button, Disclosure, DisclosurePanel } from "react-aria-components";
import { panelIcon } from "~/frontend/charts/dashboardIcons";
import { PanelIcon, PanelIconContext } from "~/frontend/charts/PanelIcon";
import type { ViewContext } from "~/frontend/context";
import { GhostChart } from "./GhostChart";
import { panelPosition, panelUnderMore, type DashboardPanel, type PanelGap } from "./types";
import { SECONDARY_BUTTON } from "~/frontend/buttonStyles";


export interface PanelGridProps {
	ctx: ViewContext;
	panels: DashboardPanel[];
}

function gapCountText(ctx: ViewContext, gap: PanelGap): string | null {
	// A count of 0 explains nothing and reads as a figure: leave it out.
	if (!gap.count) return null;
	return `${gap.count.toLocaleString(ctx.lang)}${gap.countLabel ? ` ${gap.countLabel}` : ""}`;
}

function GapBody({ ctx, gap }: { ctx: ViewContext; gap: PanelGap }) {
	const count = gapCountText(ctx, gap);
	// A placeholder's one-line description is small print (Alex, 2026-10-19).
	return (
		<p className={`m-0 ${gap.ghost ? "text-xs" : "text-sm"} text-brand-text-muted`}>
			{gap.text}
			{/* No internal codes on screen (change request tracker, C2). */}
			{count && <span className="block">{count}</span>}
		</p>
	);
}

function PanelCard({ ctx, panel }: { ctx: ViewContext; panel: DashboardPanel }) {
	const headingId = useId();
	if (panel.gap) {
		return (
			<section
				id={panel.id}
				aria-labelledby={headingId}
				data-panel-state={panel.gap.ghost ? "ghost" : "gap"}
				className={`flex min-w-0 flex-col gap-2 rounded border border-dashed border-brand-border-control bg-brand-surface-subtle p-4${panel.wide ? " lg:col-span-2" : ""}`}
			>
				<h3 id={headingId} className="delta-panel-title m-0 flex items-center gap-2 text-[1.0625rem]">
					<span className="delta-panel-iconbox flex h-16 w-16 shrink-0 items-center justify-center rounded-[0.714rem] border">
						<PanelIcon name={panelIcon(panel.id)} size={35} />
					</span>
					{panel.title}
				</h3>
				{panel.gap.ghost && <GhostChart ctx={ctx} shape={panel.gap.ghost} />}
				<GapBody ctx={ctx} gap={panel.gap} />
			</section>
		);
	}
	return (
		// ChartFrame carries its own heading, so the card is a plain region.
		<div
			id={panel.id}
			data-panel-state="ready"
			data-print="flow"
			className={`delta-layer flex min-w-0 break-inside-avoid flex-col p-4${panel.wide ? " lg:col-span-2" : ""}`}
		>
			<PanelIconContext.Provider value={panelIcon(panel.id)}>{panel.render?.()}</PanelIconContext.Provider>
		</div>
	);
}

function Grid({ ctx, panels }: { ctx: ViewContext; panels: DashboardPanel[] }) {
	return (
		<div data-print="flow" className="grid grid-cols-1 gap-4 lg:grid-cols-2 print:grid-cols-1">
			{panels.map((p) => (
				<PanelCard key={p.id} ctx={ctx} panel={p} />
			))}
		</div>
	);
}

export function PanelGrid({ ctx, panels }: PanelGridProps) {
	const sorted = [...panels].sort((a, b) => panelPosition(a) - panelPosition(b));
	const main = sorted.filter((p) => !panelUnderMore(p));
	const more = sorted.filter(panelUnderMore);

	return (
		<div className="flex flex-col gap-4">
			<Grid ctx={ctx} panels={main} />
			{more.length > 0 && (
				// Printing opens it (print.css), so paper carries every panel.
				<Disclosure data-print="expand" className="flex flex-col gap-4">
					{({ isExpanded }) => (
						<>
							<Button
								slot="trigger"
								data-print="hide"
								className={`self-start ${SECONDARY_BUTTON}`}
							>
								{isExpanded
									? ctx.t({ code: "dashboard.show_fewer", msg: "Show fewer panels" })
									: ctx.t(
											{ code: "dashboard.show_more", msg: "Show {n} more panels" },
											{ n: more.length },
										)}
							</Button>
							<DisclosurePanel>
								<Grid ctx={ctx} panels={more} />
							</DisclosurePanel>
						</>
					)}
				</Disclosure>
			)}
		</div>
	);
}

export default PanelGrid;
