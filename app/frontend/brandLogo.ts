import logoUrl from "~/assets/delta-resilience-logo.png";

/**
 * The DELTA Resilience logo: top bar, printed pages and chart downloads.
 * It is imported, not served from public/, so the build puts a hash of the
 * image in its file name. Files under /assets are cached by browsers for a
 * year, so a new image under the same name would not reach returning users.
 * To change the logo, replace the PNG and its size here.
 */
export const BRAND_LOGO = {
	src: logoUrl,
	alt: "DELTA Resilience",
	width: 880,
	height: 155,
};
