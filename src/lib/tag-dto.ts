/**
 * The tag shape returned by the machine API. Audit fields (`updatedBy`,
 * `updatedByName`) are deliberately excluded — machine clients have no business
 * knowing which staff member last edited a tag.
 */
export interface TagDto {
	tagId: string;
	group: string;
	groupId: string | null;
	lat: number | null;
	lng: number | null;
	updatedAt: string;
}

interface TagRecord {
	id: string;
	group: string;
	groupId: string | null;
	lat: number | null;
	lng: number | null;
	updatedAt: Date;
}

export function toTagDto(tag: TagRecord): TagDto {
	return {
		tagId: tag.id,
		group: tag.group,
		groupId: tag.groupId,
		lat: tag.lat,
		lng: tag.lng,
		updatedAt: tag.updatedAt.toISOString(),
	};
}
