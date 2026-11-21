import type { ReactNode } from "react";
import { CircleX, Info, TriangleAlert } from "lucide-react";

// ICT message banner (unisdr/delta-design@a86cc3a, DESIGN.md "Message banner",
// GR-093): status fill and border, radius-lg, a 16px icon top-aligned,
// padding 12px 16px, gap 12px. G8, PD-DEC-129.
type Tone = "info" | "warning" | "error";

const TONES: Record<Tone, { box: string; icon: string; Icon: typeof Info }> = {
	info: { box: "bg-info-bg border-info-border", icon: "text-info", Icon: Info },
	warning: {
		box: "bg-warn-bg border-warn-border",
		icon: "text-warn",
		Icon: TriangleAlert,
	},
	error: {
		box: "bg-crit-bg border-crit-border",
		icon: "text-crit",
		Icon: CircleX,
	},
};

export function NoticeBanner(props: {
	tone: Tone;
	children: ReactNode;
	role?: "note" | "status" | "alert";
	className?: string;
}) {
	const { box, icon, Icon } = TONES[props.tone];
	return (
		<div
			role={props.role ?? (props.tone === "error" ? "alert" : undefined)}
			className={`flex items-start gap-3 rounded-lg border px-4 py-3 text-sm text-fg ${box} ${props.className ?? ""}`}
		>
			<Icon
				aria-hidden="true"
				size={16}
				className={`mt-[2px] shrink-0 ${icon}`}
			/>
			<div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
				{props.children}
			</div>
		</div>
	);
}
