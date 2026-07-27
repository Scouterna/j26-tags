import type { ResolvedTag } from "#/lib/resolve-tag";

/**
 * Recorded as `updatedByName` for tags created through the machine API, where
 * there is no Keycloak user to attribute the change to. Shown in the admin UI, so
 * it is Swedish like the rest of the user-facing copy.
 */
export const API_ACTOR_NAME = "Maskin-API";

/**
 * The tag shape returned by the machine API.
 *
 * `group`, `lat` and `lng` are RESOLVED values, not stored columns — they come from
 * the Group/Member lookup tables. Keeping those key names means a client that only
 * wants "which group, and where" needs no changes, while `groupId`/`memberNo` and
 * `resolved` are there for clients that care about the references themselves.
 *
 * Audit fields (`updatedBy`, `updatedByName`) are deliberately excluded — machine
 * clients have no business knowing which staff member last edited a tag.
 */
export interface TagDto {
	tagId: string;
	/** Scout group number the tag points at. */
	groupId: string | null;
	/** Member number the tag points at. */
	memberNo: string | null;
	/** Group name, resolved from groupId. Null when unknown or not referenced. */
	group: string | null;
	lat: number | null;
	lng: number | null;
	/** Which record supplied the coordinates: "group", "member" or null. */
	coordinateSource: "group" | "member" | null;
	/** False when a referenced group/member is missing from the lookup tables. */
	resolved: boolean;
	/** Which references could not be resolved, e.g. ["group"]. */
	unresolved: Array<"group" | "member">;
	updatedAt: string;
}

export function toTagDto(tag: ResolvedTag): TagDto {
	return {
		tagId: tag.tagId,
		groupId: tag.groupId,
		memberNo: tag.memberNo,
		group: tag.group,
		lat: tag.lat,
		lng: tag.lng,
		coordinateSource: tag.coordinateSource,
		resolved: tag.resolved,
		unresolved: tag.unresolved,
		updatedAt: tag.updatedAt.toISOString(),
	};
}
