import { createServerFn } from "@tanstack/react-start";
import { prisma } from "#/db";
import type { AppUser } from "#/lib/auth";
import { CsvFormatError, type CsvRowError, parseTagCsv } from "#/lib/csv";
import { getCapabilities } from "#/lib/permissions";
import {
	type GroupRecord,
	type MemberRecord,
	type ResolvedTag,
	resolveTag,
	resolveTags,
} from "#/lib/resolve-tag";
import { normalizeTagId } from "#/lib/tag-id";
import { parseTagId, parseTagRefs, type TagRefs } from "#/lib/tag-input";
import { requireUser } from "#/server/auth";
import { withLogging } from "#/server/utils";

/**
 * Server functions for tags. A tag stores only references (groupId, memberNo);
 * the group name and coordinates are resolved from the lookup tables at read time
 * via #/lib/resolve-tag.
 *
 * Every handler re-checks the caller's roles — route-level gating in the UI is a
 * convenience, not the enforcement point.
 */

const DEFAULT_PAGE_SIZE = 50;
const MAX_PAGE_SIZE = 200;
/** Guard against someone pasting a whole spreadsheet into the import box. */
const MAX_IMPORT_ROWS = 5000;

async function requireLookup(): Promise<AppUser> {
	const user = await requireUser();
	if (!getCapabilities(user.roles).canLookup) {
		throw new Response("Forbidden", { status: 403 });
	}
	return user;
}

async function requireManage(): Promise<AppUser> {
	const user = await requireUser();
	if (!getCapabilities(user.roles).canManage) {
		throw new Response("Forbidden", { status: 403 });
	}
	return user;
}

function badRequest(message: string): never {
	throw new Response(message, { status: 400 });
}

function editorStamp(user: AppUser) {
	return { updatedBy: user.sub, updatedByName: user.name };
}

/** Validate the references a tag carries, surfacing the Swedish message. */
function validateTagRefs(input: {
	groupId?: string | null;
	memberNo?: string | null;
}): TagRefs {
	const result = parseTagRefs(input);
	if (!result.ok) badRequest(result.message);
	return result.value;
}

/**
 * Load the groups and members a set of tags points at. Only the referenced rows
 * are fetched, so a page of 50 tags costs two small queries rather than loading
 * both lookup tables.
 */
async function loadReferences(
	tags: Array<{ groupId: string | null; memberNo: string | null }>,
): Promise<{ groups: GroupRecord[]; members: MemberRecord[] }> {
	const groupIds = [
		...new Set(
			tags.map((t) => t.groupId).filter((n): n is string => n !== null),
		),
	];
	const memberNos = [
		...new Set(
			tags.map((t) => t.memberNo).filter((n): n is string => n !== null),
		),
	];

	const [groups, members] = await Promise.all([
		groupIds.length
			? prisma.group.findMany({
					where: { groupId: { in: groupIds } },
					select: { groupId: true, name: true, lat: true, lng: true },
				})
			: Promise.resolve([]),
		memberNos.length
			? prisma.member.findMany({
					where: { memberNo: { in: memberNos } },
					select: { memberNo: true, lat: true, lng: true },
				})
			: Promise.resolve([]),
	]);

	return { groups, members };
}

export interface ListTagsInput {
	/** Free-text search across tag id, group number, member number and group name. */
	query?: string;
	/** Exact group filter, as picked from the group dropdown. */
	groupId?: string;
	/** 1-based. */
	page?: number;
	pageSize?: number;
}

export interface ListTagsResult {
	tags: ResolvedTag[];
	total: number;
	page: number;
	pageSize: number;
}

export const listTags = createServerFn({ method: "GET" })
	.inputValidator((input: ListTagsInput | undefined) => input ?? {})
	.handler(({ data }) =>
		withLogging("listTags", async (): Promise<ListTagsResult> => {
			await requireLookup();

			const page = Math.max(1, Math.floor(data.page ?? 1));
			const pageSize = Math.min(
				MAX_PAGE_SIZE,
				Math.max(1, Math.floor(data.pageSize ?? DEFAULT_PAGE_SIZE)),
			);

			const query = data.query?.trim() ?? "";

			// Searching by group NAME has to go through the lookup table first: the
			// name isn't on Tag any more, so resolve matching names to numbers and
			// include those in the tag query.
			let groupIdsByName: string[] = [];
			if (query) {
				const matches = await prisma.group.findMany({
					where: { name: { contains: query, mode: "insensitive" } },
					select: { groupId: true },
					take: 200,
				});
				groupIdsByName = matches.map((g) => g.groupId);
			}

			const where = {
				...(data.groupId ? { groupId: data.groupId } : {}),
				...(query
					? {
							OR: [
								// Tag ids are stored normalised, so search the normalised form.
								{ id: { startsWith: normalizeTagId(query) } },
								{ groupId: { contains: query, mode: "insensitive" as const } },
								{ memberNo: { contains: query, mode: "insensitive" as const } },
								...(groupIdsByName.length
									? [{ groupId: { in: groupIdsByName } }]
									: []),
							],
						}
					: {}),
			};

			const [tags, total] = await Promise.all([
				prisma.tag.findMany({
					where,
					orderBy: [{ groupId: "asc" }, { id: "asc" }],
					skip: (page - 1) * pageSize,
					take: pageSize,
				}),
				prisma.tag.count({ where }),
			]);

			const { groups, members } = await loadReferences(tags);

			return {
				tags: resolveTags(tags, groups, members),
				total,
				page,
				pageSize,
			};
		}),
	);

/** Group numbers and names, for the admin list filter and form autocomplete. */
export const listGroupOptions = createServerFn({ method: "GET" }).handler(() =>
	withLogging("listGroupOptions", async () => {
		await requireLookup();
		return prisma.group.findMany({
			select: { groupId: true, name: true },
			orderBy: { name: "asc" },
		});
	}),
);

async function resolveOne(tagId: string): Promise<ResolvedTag | null> {
	const tag = await prisma.tag.findUnique({ where: { id: tagId } });
	if (!tag) return null;

	const [group, member] = await Promise.all([
		tag.groupId
			? prisma.group.findUnique({
					where: { groupId: tag.groupId },
					select: { groupId: true, name: true, lat: true, lng: true },
				})
			: Promise.resolve(null),
		tag.memberNo
			? prisma.member.findUnique({
					where: { memberNo: tag.memberNo },
					select: { memberNo: true, lat: true, lng: true },
				})
			: Promise.resolve(null),
	]);

	return resolveTag(tag, group, member);
}

export const getTag = createServerFn({ method: "GET" })
	.inputValidator((input: { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("getTag", async () => {
			await requireLookup();

			const tagId = parseTagId(data.tagId);
			if (!tagId) badRequest("Ogiltigt tagg-ID.");

			const resolved = await resolveOne(tagId);
			if (!resolved) throw new Response("Not Found", { status: 404 });
			return resolved;
		}),
	);

/**
 * Lookup for the lost-tag page. Unlike {@link getTag} a miss is not an error —
 * "this tag is not registered" is a normal, expected answer.
 */
export const lookupTag = createServerFn({ method: "GET" })
	.inputValidator((input: { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("lookupTag", async () => {
			await requireLookup();

			const tagId = parseTagId(data.tagId);
			if (!tagId) badRequest("Ogiltigt tagg-ID.");

			return { tagId, tag: await resolveOne(tagId) };
		}),
	);

export interface TagRefInput {
	groupId?: string | null;
	memberNo?: string | null;
}

export const createTag = createServerFn({ method: "POST" })
	.inputValidator((input: TagRefInput & { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("createTag", async () => {
			const user = await requireManage();

			const tagId = parseTagId(data.tagId);
			if (!tagId) badRequest("Ogiltigt tagg-ID.");

			const refs = validateTagRefs(data);

			const existing = await prisma.tag.findUnique({ where: { id: tagId } });
			if (existing) {
				throw new Response(`Taggen ${tagId} finns redan.`, { status: 409 });
			}

			return prisma.tag.create({
				data: { id: tagId, ...refs, ...editorStamp(user) },
			});
		}),
	);

export const updateTag = createServerFn({ method: "POST" })
	.inputValidator((input: TagRefInput & { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("updateTag", async () => {
			const user = await requireManage();

			// The tag id is the physical chip's UID — it is never edited. To move
			// references to a different chip, delete and recreate.
			const tagId = normalizeTagId(data.tagId);
			const refs = validateTagRefs(data);

			const existing = await prisma.tag.findUnique({ where: { id: tagId } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			return prisma.tag.update({
				where: { id: tagId },
				data: { ...refs, ...editorStamp(user) },
			});
		}),
	);

export const deleteTag = createServerFn({ method: "POST" })
	.inputValidator((input: { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("deleteTag", async () => {
			await requireManage();

			const tagId = normalizeTagId(data.tagId);
			const existing = await prisma.tag.findUnique({ where: { id: tagId } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			await prisma.tag.delete({ where: { id: tagId } });
			return { tagId };
		}),
	);

// ── CSV import ───────────────────────────────────────────────────────────────

export type ImportMode = "create-only" | "upsert";

export interface ImportPreviewRow {
	rowNumber: number;
	tagId: string;
	groupId: string | null;
	memberNo: string | null;
	status: "new" | "update" | "skip";
	/** Resolved group name, so the operator can sanity-check the numbers. */
	groupName: string | null;
	/** True when a referenced group/member is not in the lookup tables yet. */
	hasUnresolvedRefs: boolean;
}

export interface ImportPreview {
	rows: ImportPreviewRow[];
	errors: CsvRowError[];
	counts: { new: number; update: number; errors: number; unresolved: number };
}

/**
 * Parse the CSV and diff it against the DB without writing anything. `mode` only
 * affects how existing tags are labelled ("update" vs "skip").
 *
 * Unresolved references are reported but never block the import: registering a tag
 * before its group or member has been imported is expected.
 */
async function buildPreview(
	csv: string,
	mode: ImportMode,
): Promise<ImportPreview> {
	let parsed: ReturnType<typeof parseTagCsv>;
	try {
		parsed = parseTagCsv(csv);
	} catch (err) {
		if (err instanceof CsvFormatError) badRequest(err.message);
		throw err;
	}

	if (parsed.rows.length > MAX_IMPORT_ROWS) {
		badRequest(
			`Importen innehåller ${parsed.rows.length} rader. Max ${MAX_IMPORT_ROWS} rader per import.`,
		);
	}

	const [existing, { groups, members }] = await Promise.all([
		prisma.tag.findMany({
			where: { id: { in: parsed.rows.map((r) => r.tagId) } },
			select: { id: true },
		}),
		loadReferences(parsed.rows),
	]);

	const existingIds = new Set(existing.map((t) => t.id));
	const groupsByNo = new Map(groups.map((g) => [g.groupId, g]));
	const memberNos = new Set(members.map((m) => m.memberNo));

	const rows: ImportPreviewRow[] = parsed.rows.map((row) => {
		const status = !existingIds.has(row.tagId)
			? ("new" as const)
			: mode === "upsert"
				? ("update" as const)
				: ("skip" as const);

		const groupMissing = row.groupId !== null && !groupsByNo.has(row.groupId);
		const memberMissing = row.memberNo !== null && !memberNos.has(row.memberNo);

		return {
			rowNumber: row.rowNumber,
			tagId: row.tagId,
			groupId: row.groupId,
			memberNo: row.memberNo,
			status,
			groupName: row.groupId
				? (groupsByNo.get(row.groupId)?.name ?? null)
				: null,
			hasUnresolvedRefs: groupMissing || memberMissing,
		};
	});

	return {
		rows,
		errors: parsed.errors,
		counts: {
			new: rows.filter((r) => r.status === "new").length,
			update: rows.filter((r) => r.status === "update").length,
			errors: parsed.errors.length,
			unresolved: rows.filter((r) => r.hasUnresolvedRefs).length,
		},
	};
}

export const previewImport = createServerFn({ method: "POST" })
	.inputValidator((input: { csv: string; mode: ImportMode }) => input)
	.handler(({ data }) =>
		withLogging("previewImport", async () => {
			await requireManage();
			return buildPreview(data.csv, data.mode);
		}),
	);

export const commitImport = createServerFn({ method: "POST" })
	.inputValidator((input: { csv: string; mode: ImportMode }) => input)
	.handler(({ data }) =>
		withLogging("commitImport", async () => {
			const user = await requireManage();

			// Re-parse server-side rather than trusting rows the browser parsed.
			const preview = await buildPreview(data.csv, data.mode);

			if (preview.errors.length > 0) {
				badRequest(
					`Importen avbröts: ${preview.errors.length} rad(er) innehåller fel. Rätta filen och försök igen.`,
				);
			}
			if (preview.rows.length === 0) {
				badRequest("Filen innehåller inga rader att importera.");
			}

			const stamp = editorStamp(user);
			const toCreate = preview.rows.filter((r) => r.status === "new");
			const toUpdate = preview.rows.filter((r) => r.status === "update");

			await prisma.$transaction([
				...toCreate.map((row) =>
					prisma.tag.create({
						data: {
							id: row.tagId,
							groupId: row.groupId,
							memberNo: row.memberNo,
							...stamp,
						},
					}),
				),
				...toUpdate.map((row) =>
					prisma.tag.update({
						where: { id: row.tagId },
						data: {
							groupId: row.groupId,
							memberNo: row.memberNo,
							...stamp,
						},
					}),
				),
			]);

			return {
				created: toCreate.length,
				updated: toUpdate.length,
				skipped: preview.rows.filter((r) => r.status === "skip").length,
				unresolved: preview.counts.unresolved,
			};
		}),
	);
