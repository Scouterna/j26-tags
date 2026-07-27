/**
 * Centralised rights model for j26-tags.
 *
 * Every authorization decision derives from the Keycloak roles carried in the
 * JWT (`AppUser.roles`). This module is the single source of truth — server
 * functions and the UI must both compute capabilities from here rather than
 * checking role strings inline.
 *
 * A user with no roles can do nothing, and `/api/app-config` returns 401 for
 * them so the tool never shows up in the shell navigation.
 *
 * The static machine API key is orthogonal to all of this: machine clients
 * never carry a JWT, and a JWT never opens the machine API.
 */

/**
 * Keycloak role identifiers, as found in `resource_access["j26-tags"].roles`.
 * Use these constants instead of inline string literals so typos surface at
 * compile time.
 */
export const Role = {
	/** Full access: manage tags, import, and look up. */
	Admin: "admin",
	/** Create/edit/delete tags and run CSV imports. Implies lookup. */
	Write: "tags:write",
	/** Look up and search tags. For lost-and-found staff. */
	Read: "tags:read",
} as const;

export type RoleId = (typeof Role)[keyof typeof Role];

export interface Capabilities {
	/** Holds the `admin` role. */
	readonly isAdmin: boolean;
	/** May create, edit, delete and import tags. */
	readonly canManage: boolean;
	/** May look up and search tags. Implied by {@link canManage}. */
	readonly canLookup: boolean;
}

/**
 * Derive the capability set from a user's Keycloak roles. Pure — safe to call
 * on both the server (verified user) and the client (`user.roles`).
 */
export function getCapabilities(roles: readonly string[] = []): Capabilities {
	const set = new Set(roles);
	const isAdmin = set.has(Role.Admin);
	const canManage = isAdmin || set.has(Role.Write);
	const canLookup = canManage || set.has(Role.Read);

	return { isAdmin, canManage, canLookup };
}
