// Scale-aware charts (step G4b, PD-DEC-100): a chart draws at the pixel width
// of its card, so one SVG unit is one CSS pixel and ICT's 12 px axis text and
// 14 px bars render at those sizes. Before the first measure (server render,
// print without layout) the chart uses its design width.
import { useEffect, useRef, useState, type RefObject } from "react";

/** ICT axis and label text, in px (DESIGN.md, Charts). */
export const CHART_TEXT_PX = 12;

/** The card's content width in px, kept current as the card resizes. */
export function useChartWidth<T extends HTMLElement = HTMLDivElement>(designWidth: number): [RefObject<T | null>, number] {
	const ref = useRef<T | null>(null);
	const [width, setWidth] = useState(designWidth);
	useEffect(() => {
		const el = ref.current;
		if (!el || typeof ResizeObserver === "undefined") return;
		const read = () => {
			const w = Math.round(el.getBoundingClientRect().width);
			if (w > 0) setWidth(w);
		};
		read();
		const observer = new ResizeObserver(read);
		observer.observe(el);
		return () => observer.disconnect();
	}, []);
	return [ref, width];
}
