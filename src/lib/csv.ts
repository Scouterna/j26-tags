import { isValidTagId, normalizeTagId } from "#/lib/tag-id";

/**
 * CSV bulk import for tags.
 *
 * Deliberately forgiving about the things Swedish Excel does to a CSV file:
 * a UTF-8 BOM, `;` as the delimiter, and `,` as the decimal separator. Column
 * order is free; only `tagId` and `group` are required columns.
 *
 * Pure — no DB access. The server re-runs this on the raw CSV text at commit
 * time rather than trusting rows parsed in the browser.
 */

export interface ParsedTagRow {
	/** 1-based line number in the original text, for error messages. */
	rowNumber: number;
	tagId: string;
	group: string;
	groupId: string | null;
	lat: number | null;
	lng: number | null;
}

export interface CsvRowError {
	rowNumber: number;
	message: string;
}

export interface ParseCsvResult {
	rows: ParsedTagRow[];
	errors: CsvRowError[];
}

const REQUIRED_COLUMNS = ["tagid", "group"] as const;
const KNOWN_COLUMNS = ["tagid", "group", "groupid", "lat", "lng"] as const;

/** Values that mean "not set" in a hand-maintained spreadsheet. */
const EMPTY_VALUES = new Set(["", "-", "–", "null", "n/a"]);

function isEmpty(value: string): boolean {
	return EMPTY_VALUES.has(value.trim().toLowerCase());
}

/** Pick the delimiter that yields more fields in the header line. */
function detectDelimiter(headerLine: string): "," | ";" {
	return splitLine(headerLine, ";").length > splitLine(headerLine, ",").length
		? ";"
		: ",";
}

/** Split one CSV line, honouring double-quoted fields and `""` escapes. */
function splitLine(line: string, delimiter: string): string[] {
	const fields: string[] = [];
	let current = "";
	let inQuotes = false;

	for (let i = 0; i < line.length; i++) {
		const char = line[i];
		if (inQuotes) {
			if (char === '"') {
				if (line[i + 1] === '"') {
					current += '"';
					i++;
				} else {
					inQuotes = false;
				}
			} else {
				current += char;
			}
		} else if (char === '"') {
			inQuotes = true;
		} else if (char === delimiter) {
			fields.push(current);
			current = "";
		} else {
			current += char;
		}
	}
	fields.push(current);

	return fields;
}

/**
 * Parse a coordinate. Accepts `57.7`, `57,7` and `-12.0`. Returns `undefined`
 * for values that aren't numbers so the caller can report a row error, and
 * `null` for values that are legitimately blank.
 */
function parseCoordinate(
	value: string,
	max: number,
): number | null | undefined {
	if (isEmpty(value)) return null;
	const parsed = Number(value.trim().replace(",", "."));
	if (!Number.isFinite(parsed)) return undefined;
	if (Math.abs(parsed) > max) return undefined;
	return parsed;
}

/** Thrown for problems with the file as a whole rather than a single row. */
export class CsvFormatError extends Error {}

export function parseTagCsv(text: string): ParseCsvResult {
	// Strip a UTF-8 BOM and normalise line endings.
	const clean = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
	const lines = clean.split("\n");

	const headerIndex = lines.findIndex((line) => line.trim() !== "");
	if (headerIndex === -1) {
		throw new CsvFormatError("Filen är tom.");
	}

	const delimiter = detectDelimiter(lines[headerIndex]);
	const header = splitLine(lines[headerIndex], delimiter).map((h) =>
		h.trim().toLowerCase(),
	);

	const missing = REQUIRED_COLUMNS.filter((c) => !header.includes(c));
	if (missing.length > 0) {
		throw new CsvFormatError(
			`Rubrikraden saknar kolumn(er): ${missing.join(", ")}. Förväntat format: tagId,group,groupId,lat,lng`,
		);
	}

	const unknown = header.filter(
		(h) =>
			h !== "" && !KNOWN_COLUMNS.includes(h as (typeof KNOWN_COLUMNS)[number]),
	);
	if (unknown.length > 0) {
		throw new CsvFormatError(
			`Okänd(a) kolumn(er) i rubrikraden: ${unknown.join(", ")}`,
		);
	}

	const columnIndex = (name: string) => header.indexOf(name);
	const idxTagId = columnIndex("tagid");
	const idxGroup = columnIndex("group");
	const idxGroupId = columnIndex("groupid");
	const idxLat = columnIndex("lat");
	const idxLng = columnIndex("lng");

	const rows: ParsedTagRow[] = [];
	const errors: CsvRowError[] = [];
	const seen = new Map<string, number>();

	for (let i = headerIndex + 1; i < lines.length; i++) {
		const line = lines[i];
		if (line.trim() === "") continue;

		const rowNumber = i + 1;
		const fields = splitLine(line, delimiter);
		const field = (index: number) =>
			index >= 0 ? (fields[index] ?? "").trim() : "";

		const tagId = normalizeTagId(field(idxTagId));
		if (!isValidTagId(tagId)) {
			errors.push({
				rowNumber,
				message: `Ogiltigt tagg-ID: "${field(idxTagId)}"`,
			});
			continue;
		}

		const previous = seen.get(tagId);
		if (previous !== undefined) {
			errors.push({
				rowNumber,
				message: `Tagg-ID ${tagId} förekommer flera gånger (även på rad ${previous})`,
			});
			continue;
		}

		const group = field(idxGroup);
		if (group === "") {
			errors.push({ rowNumber, message: "Grupp får inte vara tom" });
			continue;
		}

		const lat = parseCoordinate(field(idxLat), 90);
		if (lat === undefined) {
			errors.push({
				rowNumber,
				message: `Ogiltig latitud: "${field(idxLat)}"`,
			});
			continue;
		}

		const lng = parseCoordinate(field(idxLng), 180);
		if (lng === undefined) {
			errors.push({
				rowNumber,
				message: `Ogiltig longitud: "${field(idxLng)}"`,
			});
			continue;
		}

		if ((lat === null) !== (lng === null)) {
			errors.push({
				rowNumber,
				message: "Ange både latitud och longitud, eller ingen av dem",
			});
			continue;
		}

		const groupIdRaw = field(idxGroupId);
		seen.set(tagId, rowNumber);
		rows.push({
			rowNumber,
			tagId,
			group,
			groupId: isEmpty(groupIdRaw) ? null : groupIdRaw,
			lat,
			lng,
		});
	}

	return { rows, errors };
}
