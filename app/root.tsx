import type { LinksFunction } from "react-router";
import type { LoaderFunctionArgs } from "react-router";

import {
	useLoaderData,
	Links,
	Meta,
	Outlet,
	Scripts,
	useLocation,
	useMatches,
	useNavigation,
} from "react-router";

import {
	sessionCookie,
	getFlashMessage,
	getUserFromSession,
	getCountrySettingsFromSession,
	getSuperAdminSession,
	getCountryAccountsIdFromSession,
} from "~/utils/session";

import { useContext, useEffect, useRef, useState } from "react";
import { markHydrated } from "~/utils/hydrated";
import { I18nContext } from "react-i18next";

import allStylesHref from "./styles/all.css?url";
import ictFormsBridgeHref from "./styles/ict-forms-bridge.css?url";

import { configAuthSupportedForm } from "~/utils/config";

import "primereact/resources/primereact.min.css";
import "primeicons/primeicons.css";
import { PrimeReactProvider } from "primereact/api";

import { translationsScriptSrc } from "./backend.server/translationsScript.server";
import { getLanguageAllowDefault } from "./utils/lang.backend";
import { ViewContext } from "./frontend/context";
import { isAdminRoute } from "./utils/url.backend";
import { authLoaderGetOptionalUserForFrontend } from "./utils/auth";
import { Toast } from "primereact/toast";
import RegularMenuBar from "./components/RegularMenuBar";
import { isDataEntryPath, PageBrand } from "./frontend/PageBrand";
import { AnalysisLoader, loaderSection } from "./frontend/AnalysisLoader";
import { UX } from "./frontend/uxFeatures";
import { isStaleChunkError, shouldReloadForStaleChunk } from "./utils/staleChunk";
import { getTenantOutline } from "./backend.server/models/geo/tenantExtent";
import SuperAdminMenuBar from "./components/SuperAdminMenuBar";
import InactivityWarning from "./components/InactivityWarning";
import {
	isRouteErrorResponse,
	useRouteError,
	useRouteLoaderData,
} from "react-router";
import { Footer } from "./frontend/footer/footer";

import { getUserRoleFromSession } from "~/utils/session";
import { UserCountryAccountRepository } from "~/db/queries/userCountryAccountsRepository";
import { CountryAccountsRepository } from "~/db/queries/countryAccountsRepository";
import { requestContextMiddleware } from "~/middleware/requestContext.server";
import { i18nextMiddleware } from "~/middleware/i18next.server";

// Runs before any loader/action in the matched route tree, for every request
// See openspec/changes/archive/2026-07-02-ca-request-context-middleware/design.md Decision 3.
// i18nextMiddleware appended after requestContextMiddleware for future step-2 (user.preferredLocale) use; no current dependency.
export const middleware = [requestContextMiddleware, i18nextMiddleware];

/** Data-entry routes that take the ICT form bridge (step G5; PD-DEC-86). */
const ICT_FORM_ROUTES = /^\/[a-z]{2}\/(disaster-record|disaster-event|hazardous-event)(\/|$)/;

export const links: LinksFunction = () => [
	{ rel: "stylesheet", href: "/assets/css/style-dts.css?asof=20250630" },
	{ rel: "stylesheet", href: allStylesHref },
	{ rel: "stylesheet", href: "/assets/themes/lara-light-blue/theme.css" },
	// ICT design guardrails step G5: after Lara, so the form bridge wins.
	{ rel: "stylesheet", href: ictFormsBridgeHref },
];

export const loader = async (
	routeArgs: LoaderFunctionArgs,
): Promise<Response> => {
	const { request } = routeArgs;
	const onAdminRoute = isAdminRoute(request);

	const user = await getUserFromSession(request);
	const superAdminSession = await getSuperAdminSession(request);
	const session = await sessionCookie().getSession(
		request.headers.get("Cookie"),
	);
	const message = getFlashMessage(session);
	const userForRoute = onAdminRoute ? undefined : user;
	const superAdminSessionForRoute = onAdminRoute
		? superAdminSession
		: undefined;

	const userRole = await getUserRoleFromSession(request);
	const isCountryAccountSelected = onAdminRoute
		? false
		: (await getCountryAccountsIdFromSession(request))
			? true
			: false;
	const isFormAuthSupported = configAuthSupportedForm();

	let activeInstanceCount = 0;
	if (userForRoute) {
		activeInstanceCount =
			await UserCountryAccountRepository.countActiveByUserId(
				userForRoute.user.id,
			);
	}

	// Admin routes only honor super admin sessions.
	const isSuperAdmin = !!superAdminSessionForRoute;
	const effectiveUserRole = onAdminRoute
		? isSuperAdmin
			? "super_admin"
			: ""
		: userRole;

	// Use different settings for super admin routes
	let settings;
	if (onAdminRoute) {
		// Admin routes always use default global settings.
		settings = null; // This will cause defaults to be used below
	} else {
		// For regular user routes, use country-specific settings
		settings = await getCountrySettingsFromSession(request);
	}

	const websiteName = settings ? settings.websiteName : undefined;
	const websiteLogo = settings
		? settings.websiteLogo
		: "/assets/country-instance-logo.png";
	const footerUrlPrivacyPolicy = settings
		? settings.footerUrlPrivacyPolicy
		: "";
	const footerUrlTermsConditions = settings
		? settings.footerUrlTermsConditions
		: "";
	const dtsInstanceCtryIso3 = settings ? settings.dtsInstanceCtryIso3 : "USA";
	const currencyCode = settings ? settings.currencyCode : "USD";

	const lang = getLanguageAllowDefault(routeArgs);
	const userForFrontend = onAdminRoute
		? isSuperAdmin
			? {
					role: "super_admin",
					firstName: "Super",
					lastName: "Admin",
				}
			: null
		: await authLoaderGetOptionalUserForFrontend(routeArgs);

	// The dictionary loads as a cached, versioned script, not inline data.
	const translationsSrc = translationsScriptSrc(lang);

	// The country after the Data Entry page title (Alex, 2026-10-20): the
	// instance settings, else the country account's own name (cached).
	let brandCountry: string | null = null;
	if (!onAdminRoute && isDataEntryPath(new URL(request.url).pathname)) {
		const accountId = await getCountryAccountsIdFromSession(request);
		brandCountry =
			((settings?.countryName as string | undefined) || (accountId ? (await getTenantOutline(accountId)).name : null)) ?? null;
	}

	// The instance a signed-in user is in always shows in the top menu
	// (PD-DEC-133): the website name, else the country account's country.
	let siteName: string | undefined = websiteName || undefined;
	if (!siteName && !onAdminRoute && userForRoute) {
		const accountId = await getCountryAccountsIdFromSession(request);
		if (accountId) {
			siteName =
				(await CountryAccountsRepository.getCountryName(accountId)) ??
				undefined;
		}
	}

	return Response.json(
		{
			common: {
				lang,
				user: userForFrontend,
			},
			translationsSrc,
			brandCountry,
			isLoggedIn: onAdminRoute ? isSuperAdmin : !!userForRoute,
			isCountryAccountSelected,
			activeInstanceCount,
			userRole: effectiveUserRole || "",
			isSuperAdmin: isSuperAdmin,
			isFormAuthSupported: isFormAuthSupported,
			flashMessage: message,
			confSiteName: siteName,
			confSiteLogo: websiteLogo,
			confFooterURLPrivPolicy: footerUrlPrivacyPolicy,
			confFooterURLTermsConds: footerUrlTermsConditions,
			env: {
				CURRENCY_CODES: currencyCode,
				DTS_INSTANCE_CTRY_ISO3: dtsInstanceCtryIso3,
				SUPPORT_EMAIL: process.env.SUPPORT_EMAIL || "",
				SUPPORT_URL: process.env.SUPPORT_URL || "",
			},
		},
		{
			headers: {
				"Set-Cookie": await sessionCookie().commitSession(session),
			},
		},
	);
};

export default function Screen() {
	const loaderData = useLoaderData();
	const location = useLocation();
	const matches = useMatches();
	const navigation = useNavigation();
	const [routeProgressVisible, setRouteProgressVisible] = useState(false);
	const [routeProgressStarted, setRouteProgressStarted] = useState(false);
	let ctx = new ViewContext();
	const onAdminRoute = location.pathname.startsWith(ctx.url("/admin/"));
	const hideMainNavigation = matches.some((match) => {
		const routeHandle = match.handle as
			| { hideMainNavigation?: boolean }
			| undefined;
		return routeHandle?.hideMainNavigation === true;
	});

	const {
		isLoggedIn,
		flashMessage,
		confSiteName,
		// confSiteLogo,
		confFooterURLPrivPolicy,
		confFooterURLTermsConds,
		userRole,
		// isSuperAdmin,
		// isFormAuthSupported,
		translationsSrc,
		brandCountry,
		isCountryAccountSelected,
		activeInstanceCount,
	} = loaderData;
	const firstName = loaderData.common?.user?.firstName || "";
	const lastName = loaderData.common?.user?.lastName || "";
	const toast = useRef<Toast>(null);
	// Read at render time, not in the loader — avoids a race with child-route loadNamespaces() loaders.
	const i18nResourceBundle =
		useContext(I18nContext)?.i18n.getDataByLanguage(loaderData.common.lang) ??
		{};

	// <html data-hydrated="true"> once React runs on the page (checks wait for it).
	useEffect(() => markHydrated(), []);

	useEffect(() => {
		if (flashMessage) {
			toast?.current?.show({
				severity: flashMessage.type,
				detail: flashMessage.text,
				life: 3000,
			});
		}
	}, [flashMessage]);

	useEffect(() => {
		if (navigation.state === "idle") {
			if (!routeProgressStarted) {
				return;
			}

			const hideTimer = window.setTimeout(() => {
				setRouteProgressVisible(false);
				setRouteProgressStarted(false);
			}, 300);

			return () => window.clearTimeout(hideTimer);
		}

		const showTimer = window.setTimeout(() => {
			setRouteProgressStarted(true);
			setRouteProgressVisible(true);
		}, 150);

		return () => window.clearTimeout(showTimer);
	}, [navigation.state, routeProgressStarted]);

	// The waiting screen for Analysis and Geoportal (Alex, 2026-10-22). UX-1:
	// a change within the same page (a filter or a view) keeps the page and
	// shows a sheen on each card instead of the full-screen wait.
	const loadingSection =
		routeProgressVisible && navigation.location ? loaderSection(navigation.location.pathname) : null;
	const refreshingInPlace = UX[1] && loadingSection !== null && loadingSection === loaderSection(location.pathname);

	return (
		<html
			lang={loaderData.common.lang}
			dir={loaderData.common.lang === "ar" ? "rtl" : "ltr"}
			// ICT design guardrails step G5: the form bridge applies to the
			// data-entry routes only (app/styles/ict-forms-bridge.css).
			data-ict-forms={ICT_FORM_ROUTES.test(location.pathname) ? "" : undefined}
			suppressHydrationWarning
		>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width,initial-scale=1" />
				<link rel="icon" type="image/x-icon" href="/favicon.ico" />
				<Meta />
				<Links />
				{/* Blocking on purpose: t() needs the dictionary before hydration. */}
				<script src={translationsSrc} />
				<script
					type="application/json"
					id="i18n-resource-bundle"
					dangerouslySetInnerHTML={{
						__html: JSON.stringify(i18nResourceBundle),
					}}
				/>
			</head>
			<body>
				<style>
					{`
						@keyframes route-progress-bar {
							0% {
								transform: translateX(-90%);
								opacity: 0.7;
							}
							50% {
								transform: translateX(35%);
								opacity: 1;
							}
							100% {
								transform: translateX(120%);
								opacity: 0.7;
							}
						}

						@media (prefers-reduced-motion: reduce) {
							.route-progress-bar {
								animation: none !important;
							}
						}
					`}
				</style>
				<Toast
					ref={toast}
					position={loaderData.common.lang === "ar" ? "top-left" : "top-right"}
				/>
				{/* The waiting screen while Analysis or Geoportal loads (Alex, 2026-10-22). */}
				{loadingSection && !refreshingInPlace ? <AnalysisLoader ctx={ctx} section={loadingSection} /> : null}
				{routeProgressVisible ? (
					<div className="fixed inset-x-0 top-0 z-[9999] h-1 w-full overflow-hidden bg-slate-200">
						<div
							className="route-progress-bar h-full w-1/3 rounded-r-full bg-[#004F91] shadow-[0_0_12px_rgba(0,79,145,0.6)]"
							style={{
								animation: "route-progress-bar 1.2s ease-in-out infinite",
							}}
						/>
					</div>
				) : null}
				<PrimeReactProvider
					value={{
						ripple: true,
					}}
				>
					<InactivityWarning ctx={ctx} loggedIn={isLoggedIn} />
					<div className="min-h-screen flex flex-col bg-bg">
						{/* WCAG 2.4.1: skip the menu bar to the page content. */}
						{!hideMainNavigation ? (
							<a href="#main" className="delta-skip-link">
								{ctx.t({ code: "common.skip_to_main", msg: "Skip to main content" })}
							</a>
						) : null}
						{/* Header */}
						{!hideMainNavigation ? (
							<header className="delta-topnav w-full">
								<div>
									{onAdminRoute ? (
										<SuperAdminMenuBar
											isLoggedIn={isLoggedIn}
											siteName={confSiteName}
											firstName={firstName}
											lastName={lastName}
										/>
									) : (
										<RegularMenuBar
											isLoggedIn={isLoggedIn}
											userRole={userRole}
											isCountryAccountSelected={isCountryAccountSelected}
											activeInstanceCount={activeInstanceCount}
											siteName={confSiteName}
											firstName={firstName}
											lastName={lastName}
										/>
									)}
								</div>
							</header>
						) : null}

						{/* Main Content */}
						<main id="main" tabIndex={-1} data-dashboard-refreshing={refreshingInPlace ? "" : undefined} className="delta-main flex-1 w-full">
							{/* On paper the top bar is hidden, so the logo heads every printed page,
							    twice the screen size, 2pt above the page heading (Alex, 2026-10-19). */}
							<div className="delta-print-logo hidden print:block w-full">
								{/* One level below main, like the heading and content, so on paper
								    the logo and rule keep mg-container's side padding and line up. */}
								<div className="mg-container">
								<img
									src="/assets/images/delta-resilience-logo.png"
									alt="DELTA Resilience: Disaster Event Loss and Damage Tracking and Analysis for Resilience"
									width={705}
									height={130}
									// The 2pt gaps are margins: print.css zeroes padding inside main.
									className="mb-[2pt] h-20 w-auto"
								/>
								{/* A rule under the logo on paper (Alex, 2026-10-19). */}
								<hr className="m-0 mb-[2pt] border-0 border-t border-data-dashboard-ink" />
								</div>
							</div>
							{/* Data Entry pages share one section heading (Alex, 2026-10-19). */}
							{isDataEntryPath(location.pathname) && !hideMainNavigation ? (
								<div className="w-full">
									{/* One level below main, as the content is: print.css zeroes the
									    padding of main's own children, so mg-container keeps its side
									    padding on paper too (Geoportal's print measurement). */}
									<div className="mg-container pt-6 print:pt-0">
										<PageBrand ctx={ctx} section="data" country={brandCountry} />
									</div>
								</div>
							) : null}
							<div className="w-full py-8 print:pt-0">
								<Outlet />
							</div>
						</main>

						{/* Footer */}
						{!hideMainNavigation ? (
							<footer>
								<Footer
									ctx={ctx}
									siteName={confSiteName}
									urlPrivacyPolicy={confFooterURLPrivPolicy}
									urlTermsConditions={confFooterURLTermsConds}
								/>
							</footer>
						) : null}
					</div>
				</PrimeReactProvider>
				<Scripts />
			</body>
		</html>
	);
}

export function ErrorBoundary() {
	const error = useRouteError();
	// Code from before a redeploy or restart: reload once instead of showing an error.
	const staleChunk = isStaleChunkError(error);
	useEffect(() => {
		if (!staleChunk) return;
		let storage: Storage | null = null;
		try {
			storage = window.sessionStorage;
		} catch {
			storage = null;
		}
		if (shouldReloadForStaleChunk(storage, Date.now())) window.location.reload();
	}, [staleChunk]);

	const isDev = process.env.NODE_ENV === "development";
	// Runtime env vars unavailable client-side via process.env — must be serialised through the root loader
	const rootData = useRouteLoaderData("root") as any;
	const supportUrl = rootData?.env?.SUPPORT_URL || "";
	const supportEmail = rootData?.env?.SUPPORT_EMAIL || "";

	let title = "Unexpected Error";
	let message = "Something went wrong. Please try again later.";

	if (isRouteErrorResponse(error)) {
		title = `${error.status} ${error.statusText}`;
		if (isDev) {
			message = String(error.data);
		}
	} else if (error instanceof Error) {
		if (isDev) {
			message = error.message;
		}
	}

	return (
		<html suppressHydrationWarning>
			<head>
				<meta charSet="utf-8" />
				<meta name="viewport" content="width=device-width,initial-scale=1" />
				<title>Error</title>
				<Meta />
				<Links />
			</head>
			<body>
				<div className="min-h-screen bg-gray-50 px-8 py-12">
					<div className="w-full bg-white shadow-sm border border-gray-200 rounded-xl p-8">
						<div className="flex items-start gap-4 mb-6">
							<i className="pi pi-exclamation-triangle text-3xl text-red-500"></i>

							<div>
								<h1 className="text-2xl font-semibold text-gray-900">
									{title}
								</h1>

								<p className="text-gray-600 mt-2">{message}</p>
							</div>
						</div>

						<a
							href="/"
							className="inline-block bg-blue-600 text-white px-5 py-2 rounded-lg hover:bg-blue-700 transition"
						>
							Return to Home
						</a>

						{/* Support Contact */}
						{(supportUrl || supportEmail) && (
							<div className="mt-8 border-t pt-6 text-sm text-gray-600">
								If the problem persists, please contact support at{" "}
								<a
									href={supportUrl ? supportUrl : `mailto:${supportEmail}`}
									className="text-blue-600 hover:underline font-medium"
								>
									Contact Us
								</a>
								.
							</div>
						)}

						{isDev && error instanceof Error && (
							<pre className="mt-8 text-xs bg-gray-100 p-4 rounded overflow-auto border">
								{error.stack}
							</pre>
						)}
					</div>
				</div>

				<Scripts />
			</body>
		</html>
	);
}
