// Scale-aware charts (step G4b, PD-DEC-100): a chart draws at the pixel width
// of its card, so one SVG unit is one CSS pixel and ICT's 12 px axis text and
// 14 px bars render at those sizes. Before the first measure (server render,
// print without layout) the chart uses its design width.
import { useCallback, useEffect, useState } from "react";

/** ICT axis and label text, in px (DESIGN.md, Charts). */
export const CHART_TEXT_PX = 12;

/**
 * The card's content width in px, kept current as the card resizes. The ref
 * is a callback, so the measure follows the element even when it is created
 * after the chart (a panel under "Show more" that opens later).
 */
export function useChartWidth<T extends HTMLElement = HTMLDivElement>(
	designWidth: number,
): [(el: T | null) => void, number] {
	const [el, setEl] = useState<T | null>(null);
	const [width, setWidth] = useState(designWidth);
	const ref = useCallback((node: T | null) => setEl(node), []);
	useEffect(() => {
		if (!el || typeof ResizeObserver === "undefined") return;
		const read = () => {
			const w = Math.round(el.getBoundingClientRect().width);
			if (w > 0) setWidth(w);
		};
		read();
		const observer = new ResizeObserver(read);
		observer.observe(el);
		// A chart in a closed section has no size until it opens; re-read when it comes into view.
		const seen =
			typeof IntersectionObserver === "undefined"
				? null
				: new IntersectionObserver(
						(entries) => entries.some((e) => e.isIntersecting) && read(),
					);
		seen?.observe(el);
		return () => {
			observer.disconnect();
			seen?.disconnect();
		};
	}, [el]);
	return [ref, width];
}
