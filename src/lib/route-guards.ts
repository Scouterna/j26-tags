import type { AppUser } from "#/lib/auth";
import { getCapabilities } from "#/lib/permissions";

/**
 * Capability flags for route `beforeLoad`, merged into the route context.
 *
 * Guarding in `beforeLoad` rather than only in the component matters: a route
 * loader runs before its component renders, so a component-only check would
 * still let the loader call a server function and fail with a raw 403. Loaders
 * read the flag and skip fetching; the component then renders `AccessDenied`.
 *
 * Returning a flag rather than throwing keeps the response a 200 — a thrown
 * route error makes SSR answer 500 even when the error boundary renders fine.
 *
 * The server re-checks every capability regardless; this is presentation only.
 */

export function manageGuard(user: AppUser | null | undefined): {
	canManage: boolean;
} {
	return { canManage: getCapabilities(user?.roles ?? []).canManage };
}

export function lookupGuard(user: AppUser | null | undefined): {
	canLookup: boolean;
} {
	return { canLookup: getCapabilities(user?.roles ?? []).canLookup };
}
