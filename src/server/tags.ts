import { createServerFn } from "@tanstack/react-start";
import { prisma } from "#/db";
import type { AppUser } from "#/lib/auth";
import { CsvFormatError, type CsvRowError, parseTagCsv } from "#/lib/csv";
import { getCapabilities } from "#/lib/permissions";
import { isValidTagId, normalizeTagId } from "#/lib/tag-id";
import { requireUser } from "#/server/auth";
import { withLogging } from "#/server/utils";

/**
 * Server functions for the tag registry. Every handler re-checks the caller's
 * roles — route-level gating in the UI is a convenience, not the enforcement
 * point.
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

/** Shared validation for the create/update forms. */
function validateTagFields(input: TagFields): {
	group: string;
	groupId: string | null;
	lat: number | null;
	lng: number | null;
} {
	const group = input.group.trim();
	if (group === "") badRequest("Grupp måste anges.");

	const groupId = input.groupId?.trim() ?? "";

	const lat = input.lat ?? null;
	const lng = input.lng ?? null;
	if ((lat === null) !== (lng === null)) {
		badRequest("Ange både latitud och longitud, eller ingen av dem.");
	}
	if (lat !== null && (!Number.isFinite(lat) || Math.abs(lat) > 90)) {
		badRequest("Latitud måste vara mellan -90 och 90.");
	}
	if (lng !== null && (!Number.isFinite(lng) || Math.abs(lng) > 180)) {
		badRequest("Longitud måste vara mellan -180 och 180.");
	}

	return { group, groupId: groupId === "" ? null : groupId, lat, lng };
}

function editorStamp(user: AppUser) {
	return { updatedBy: user.sub, updatedByName: user.name };
}

export interface TagFields {
	group: string;
	groupId?: string | null;
	lat?: number | null;
	lng?: number | null;
}

export interface ListTagsInput {
	/** Free-text search across tag id, group and groupId. */
	query?: string;
	/** Exact group filter, as picked from the group dropdown. */
	group?: string;
	/** 1-based. */
	page?: number;
	pageSize?: number;
}

export const listTags = createServerFn({ method: "GET" })
	.inputValidator((input: ListTagsInput | undefined) => input ?? {})
	.handler(({ data }) =>
		withLogging("listTags", async () => {
			await requireLookup();

			const page = Math.max(1, Math.floor(data.page ?? 1));
			const pageSize = Math.min(
				MAX_PAGE_SIZE,
				Math.max(1, Math.floor(data.pageSize ?? DEFAULT_PAGE_SIZE)),
			);

			const query = data.query?.trim() ?? "";
			const where = {
				...(data.group ? { group: data.group } : {}),
				...(query
					? {
							OR: [
								// Tag ids are stored normalised, so search the normalised form.
								{ id: { startsWith: normalizeTagId(query) } },
								{ group: { contains: query, mode: "insensitive" as const } },
								{ groupId: { contains: query, mode: "insensitive" as const } },
							],
						}
					: {}),
			};

			const [tags, total] = await Promise.all([
				prisma.tag.findMany({
					where,
					orderBy: [{ group: "asc" }, { id: "asc" }],
					skip: (page - 1) * pageSize,
					take: pageSize,
				}),
				prisma.tag.count({ where }),
			]);

			return { tags, total, page, pageSize };
		}),
	);

/** Distinct group names, for the admin list filter and form autocomplete. */
export const listGroups = createServerFn({ method: "GET" }).handler(() =>
	withLogging("listGroups", async () => {
		await requireLookup();
		const groups = await prisma.tag.findMany({
			distinct: ["group"],
			select: { group: true },
			orderBy: { group: "asc" },
		});
		return groups.map((g) => g.group);
	}),
);

export const getTag = createServerFn({ method: "GET" })
	.inputValidator((input: { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("getTag", async () => {
			await requireLookup();

			const tagId = normalizeTagId(data.tagId);
			if (!isValidTagId(tagId)) badRequest("Ogiltigt tagg-ID.");

			const tag = await prisma.tag.findUnique({ where: { id: tagId } });
			if (!tag) throw new Response("Not Found", { status: 404 });
			return tag;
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

			const tagId = normalizeTagId(data.tagId);
			if (!isValidTagId(tagId)) badRequest("Ogiltigt tagg-ID.");

			const tag = await prisma.tag.findUnique({ where: { id: tagId } });
			return { tagId, tag };
		}),
	);

export const createTag = createServerFn({ method: "POST" })
	.inputValidator((input: TagFields & { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("createTag", async () => {
			const user = await requireManage();

			const tagId = normalizeTagId(data.tagId);
			if (!isValidTagId(tagId)) badRequest("Ogiltigt tagg-ID.");

			const fields = validateTagFields(data);

			const existing = await prisma.tag.findUnique({ where: { id: tagId } });
			if (existing) {
				throw new Response(`Taggen ${tagId} finns redan.`, { status: 409 });
			}

			return prisma.tag.create({
				data: { id: tagId, ...fields, ...editorStamp(user) },
			});
		}),
	);

export const updateTag = createServerFn({ method: "POST" })
	.inputValidator((input: TagFields & { tagId: string }) => input)
	.handler(({ data }) =>
		withLogging("updateTag", async () => {
			const user = await requireManage();

			// The tag id is the physical chip's UID — it is never edited. To move
			// metadata to a different chip, delete and recreate.
			const tagId = normalizeTagId(data.tagId);
			const fields = validateTagFields(data);

			const existing = await prisma.tag.findUnique({ where: { id: tagId } });
			if (!existing) throw new Response("Not Found", { status: 404 });

			return prisma.tag.update({
				where: { id: tagId },
				data: { ...fields, ...editorStamp(user) },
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
	group: string;
	groupId: string | null;
	lat: number | null;
	lng: number | null;
	status: "new" | "update" | "skip";
	/** Current group of an existing tag, so the operator can see what changes. */
	currentGroup?: string;
}

export interface ImportPreview {
	rows: ImportPreviewRow[];
	errors: CsvRowError[];
	counts: { new: number; update: number; errors: number };
}

/**
 * Parse the CSV and diff it against the DB without writing anything. `mode`
 * only affects how existing tags are labelled ("update" vs "skip").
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

	const existing = await prisma.tag.findMany({
		where: { id: { in: parsed.rows.map((r) => r.tagId) } },
		select: { id: true, group: true },
	});
	const existingById = new Map(existing.map((t) => [t.id, t.group]));

	const rows: ImportPreviewRow[] = parsed.rows.map((row) => {
		const currentGroup = existingById.get(row.tagId);
		if (currentGroup === undefined) return { ...row, status: "new" as const };
		return {
			...row,
			status: mode === "upsert" ? ("update" as const) : ("skip" as const),
			currentGroup,
		};
	});

	return {
		rows,
		errors: parsed.errors,
		counts: {
			new: rows.filter((r) => r.status === "new").length,
			update: rows.filter((r) => r.status === "update").length,
			errors: parsed.errors.length,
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
							group: row.group,
							groupId: row.groupId,
							lat: row.lat,
							lng: row.lng,
							...stamp,
						},
					}),
				),
				...toUpdate.map((row) =>
					prisma.tag.update({
						where: { id: row.tagId },
						data: {
							group: row.group,
							groupId: row.groupId,
							lat: row.lat,
							lng: row.lng,
							...stamp,
						},
					}),
				),
			]);

			return {
				created: toCreate.length,
				updated: toUpdate.length,
				skipped: preview.rows.filter((r) => r.status === "skip").length,
			};
		}),
	);
