/**
 * Turns a tag's references into the answer staff actually need: which group holds
 * it and where to look. Pure, so it is unit-tested and runs identically in the
 * server functions, the machine API and the UI.
 *
 * Coordinates prefer the GROUP's camp site, falling back to the member's own
 * position. The group site is where a lost tag should be returned; a member
 * coordinate is the finer-grained hint used only when the group has none.
 */

export interface TagRecord {
	id: string;
	groupId: string | null;
	memberNo: string | null;
	updatedAt: Date;
	updatedByName?: string | null;
}

export interface GroupRecord {
	groupId: string;
	name: string;
	lat: number | null;
	lng: number | null;
}

export interface MemberRecord {
	memberNo: string;
	lat: number | null;
	lng: number | null;
}

/** Which reference a tag carries that could not be found in the lookup tables. */
export type UnresolvedRef = "group" | "member";

export type CoordinateSource = "group" | "member";

export interface ResolvedTag {
	tagId: string;
	groupId: string | null;
	memberNo: string | null;
	/** Group name from the lookup table; null when unknown or not referenced. */
	group: string | null;
	lat: number | null;
	lng: number | null;
	/** Which record supplied the coordinates, or null when there are none. */
	coordinateSource: CoordinateSource | null;
	/** References the tag carries that are missing from the lookup tables. */
	unresolved: UnresolvedRef[];
	/**
	 * True when the tag carries at least one reference and every reference it
	 * carries was found. A tag with no references at all is not resolved — it
	 * cannot say where it belongs.
	 */
	resolved: boolean;
	updatedAt: Date;
}

export function resolveTag(
	tag: TagRecord,
	group: GroupRecord | null | undefined,
	member: MemberRecord | null | undefined,
): ResolvedTag {
	const unresolved: UnresolvedRef[] = [];
	if (tag.groupId && !group) unresolved.push("group");
	if (tag.memberNo && !member) unresolved.push("member");

	// Group site first; the member's own position is the fallback. A group with a
	// name but no coordinates still yields the member's, which is why this checks
	// the coordinates rather than the presence of the group record.
	let lat: number | null = null;
	let lng: number | null = null;
	let coordinateSource: CoordinateSource | null = null;

	if (group && group.lat !== null && group.lng !== null) {
		lat = group.lat;
		lng = group.lng;
		coordinateSource = "group";
	} else if (member && member.lat !== null && member.lng !== null) {
		lat = member.lat;
		lng = member.lng;
		coordinateSource = "member";
	}

	const hasAnyRef = tag.groupId !== null || tag.memberNo !== null;

	return {
		tagId: tag.id,
		groupId: tag.groupId,
		memberNo: tag.memberNo,
		group: group?.name ?? null,
		lat,
		lng,
		coordinateSource,
		unresolved,
		resolved: hasAnyRef && unresolved.length === 0,
		updatedAt: tag.updatedAt,
	};
}

/**
 * Resolve a page of tags against groups and members fetched in bulk. Callers load
 * only the records the page references rather than the whole lookup tables.
 */
export function resolveTags(
	tags: TagRecord[],
	groups: GroupRecord[],
	members: MemberRecord[],
): ResolvedTag[] {
	const groupsByNo = new Map(groups.map((g) => [g.groupId, g]));
	const membersByNo = new Map(members.map((m) => [m.memberNo, m]));

	return tags.map((tag) =>
		resolveTag(
			tag,
			tag.groupId ? groupsByNo.get(tag.groupId) : null,
			tag.memberNo ? membersByNo.get(tag.memberNo) : null,
		),
	);
}
