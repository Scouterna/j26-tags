import { isValidTagId, normalizeTagId } from "#/lib/tag-id";

/**
 * Validation for tag, group and member input, shared by the UI server functions and
 * the machine API so the two can't drift apart.
 *
 * Pure, and deliberately returns a result rather than throwing: the callers need
 * different error shapes. Server functions surface `message` (Swedish) straight
 * into the admin UI; the machine API returns the stable `code` instead, because
 * machine clients should match on an identifier, not on prose.
 */

export type InputErrorCode =
	| "invalid_tag_id"
	| "missing_reference"
	| "invalid_group_no"
	| "invalid_member_no"
	| "name_required"
	| "incomplete_coordinates"
	| "invalid_latitude"
	| "invalid_longitude";

export type ParseResult<T> =
	| { ok: true; value: T }
	| { ok: false; code: InputErrorCode; message: string };

function fail<T>(code: InputErrorCode, message: string): ParseResult<T> {
	return { ok: false, code, message };
}

/** Accepts a number or a numeric string; `undefined`/`null`/`""` mean "not set". */
function coerceCoordinate(value: unknown): number | null | undefined {
	if (value === undefined || value === null || value === "") return null;
	if (typeof value === "number")
		return Number.isFinite(value) ? value : undefined;
	if (typeof value === "string") {
		const parsed = Number(value.trim().replace(",", "."));
		return Number.isFinite(parsed) ? parsed : undefined;
	}
	return undefined;
}

export interface Coordinates {
	lat: number | null;
	lng: number | null;
}

/**
 * Coordinates are all-or-nothing: a lone value would place the point on the
 * equator or the prime meridian, which is worse than having none.
 */
export function parseCoordinates(raw: {
	lat?: unknown;
	lng?: unknown;
}): ParseResult<Coordinates> {
	const lat = coerceCoordinate(raw.lat);
	if (lat === undefined || (lat !== null && Math.abs(lat) > 90)) {
		return fail(
			"invalid_latitude",
			"Latitud måste vara ett tal mellan -90 och 90.",
		);
	}

	const lng = coerceCoordinate(raw.lng);
	if (lng === undefined || (lng !== null && Math.abs(lng) > 180)) {
		return fail(
			"invalid_longitude",
			"Longitud måste vara ett tal mellan -180 och 180.",
		);
	}

	if ((lat === null) !== (lng === null)) {
		return fail(
			"incomplete_coordinates",
			"Ange både latitud och longitud, eller ingen av dem.",
		);
	}

	return { ok: true, value: { lat, lng } };
}

/** Normalises and validates a tag id, returning null when it isn't usable. */
export function parseTagId(raw: unknown): string | null {
	if (typeof raw !== "string") return null;
	const tagId = normalizeTagId(raw);
	return isValidTagId(tagId) ? tagId : null;
}

/**
 * Group and member numbers come from Scoutnet and are numeric in practice, but this
 * stays permissive (alphanumeric plus dashes) rather than rejecting a format we
 * simply haven't seen. Bounded so junk can't become a primary key.
 */
export function parseReferenceNo(raw: unknown): string | null {
	if (typeof raw === "number" && Number.isInteger(raw)) return String(raw);
	if (typeof raw !== "string") return null;
	const value = raw.trim();
	return /^[0-9A-Za-z-]{1,32}$/.test(value) ? value : null;
}

export interface TagRefs {
	groupNo: string | null;
	memberNo: string | null;
}

/**
 * A tag must point at a group, a member, or both — otherwise it can never answer
 * "where does this belong", which is the only reason the registry exists.
 */
export function parseTagRefs(raw: {
	groupNo?: unknown;
	memberNo?: unknown;
}): ParseResult<TagRefs> {
	const hasGroup =
		raw.groupNo !== undefined && raw.groupNo !== null && raw.groupNo !== "";
	const hasMember =
		raw.memberNo !== undefined && raw.memberNo !== null && raw.memberNo !== "";

	if (!hasGroup && !hasMember) {
		return fail("missing_reference", "Ange kårnummer eller medlemsnummer.");
	}

	let groupNo: string | null = null;
	if (hasGroup) {
		groupNo = parseReferenceNo(raw.groupNo);
		if (!groupNo) return fail("invalid_group_no", "Ogiltigt kårnummer.");
	}

	let memberNo: string | null = null;
	if (hasMember) {
		memberNo = parseReferenceNo(raw.memberNo);
		if (!memberNo) return fail("invalid_member_no", "Ogiltigt medlemsnummer.");
	}

	return { ok: true, value: { groupNo, memberNo } };
}

export interface GroupFields extends Coordinates {
	name: string;
}

export function parseGroupFields(raw: {
	name?: unknown;
	lat?: unknown;
	lng?: unknown;
}): ParseResult<GroupFields> {
	const name = typeof raw.name === "string" ? raw.name.trim() : "";
	if (name === "") return fail("name_required", "Kårnamn måste anges.");

	const coords = parseCoordinates(raw);
	if (!coords.ok) return coords;

	return { ok: true, value: { name, ...coords.value } };
}
