import {
	parseCoordinates,
	parseGroupFields,
	parseReferenceNo,
	parseTagId,
	parseTagRefs,
} from "#/lib/tag-input";

/**
 * CSV bulk import for tags, groups and members.
 *
 * Deliberately forgiving about the things Swedish Excel does to a CSV file:
 * a UTF-8 BOM, `;` as the delimiter, and `,` as the decimal separator. Column
 * order is free.
 *
 * Pure — no DB access. The server re-runs this on the raw CSV text at commit
 * time rather than trusting rows parsed in the browser. Row validation delegates
 * to #/lib/tag-input so a CSV import can't accept something the forms reject.
 */

export interface CsvRowError {
	rowNumber: number;
	message: string;
}

export interface ParseCsvResult<T> {
	rows: T[];
	errors: CsvRowError[];
}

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

/** Thrown for problems with the file as a whole rather than a single row. */
export class CsvFormatError extends Error {}

/** Reads one cell; blank-ish values become undefined so validators see "absent". */
type CellReader = (column: string) => string | undefined;

interface CsvShape<T> {
	required: readonly string[];
	known: readonly string[];
	parseRow: (
		get: CellReader,
		rowNumber: number,
	) => { ok: true; value: T } | { ok: false; message: string };
	/** Identity used to detect duplicate rows within one file. */
	keyOf: (value: T) => string;
	duplicateMessage: (key: string, firstRow: number) => string;
}

function parseCsv<T>(text: string, shape: CsvShape<T>): ParseCsvResult<T> {
	// Strip a UTF-8 BOM and normalise line endings.
	const clean = text.replace(/^﻿/, "").replace(/\r\n?/g, "\n");
	const lines = clean.split("\n");

	const headerIndex = lines.findIndex((line) => line.trim() !== "");
	if (headerIndex === -1) throw new CsvFormatError("Filen är tom.");

	const delimiter = detectDelimiter(lines[headerIndex]);
	const header = splitLine(lines[headerIndex], delimiter).map((h) =>
		h.trim().toLowerCase(),
	);

	const missing = shape.required.filter(
		(c) => !header.includes(c.toLowerCase()),
	);
	if (missing.length > 0) {
		throw new CsvFormatError(
			`Rubrikraden saknar kolumn(er): ${missing.join(", ")}. Förväntade kolumner: ${shape.known.join(", ")}`,
		);
	}

	const knownLower = shape.known.map((c) => c.toLowerCase());
	const unknown = header.filter((h) => h !== "" && !knownLower.includes(h));
	if (unknown.length > 0) {
		throw new CsvFormatError(
			`Okänd(a) kolumn(er) i rubrikraden: ${unknown.join(", ")}. Förväntade kolumner: ${shape.known.join(", ")}`,
		);
	}

	const rows: T[] = [];
	const errors: CsvRowError[] = [];
	const seen = new Map<string, number>();

	for (let i = headerIndex + 1; i < lines.length; i++) {
		const line = lines[i];
		if (line.trim() === "") continue;

		// 1-based line number in the original text, so the operator can find the row.
		const rowNumber = i + 1;
		const fields = splitLine(line, delimiter);
		const get: CellReader = (column) => {
			const index = header.indexOf(column.toLowerCase());
			if (index < 0) return undefined;
			const value = (fields[index] ?? "").trim();
			return isEmpty(value) ? undefined : value;
		};

		const parsed = shape.parseRow(get, rowNumber);
		if (!parsed.ok) {
			errors.push({ rowNumber, message: parsed.message });
			continue;
		}

		const key = shape.keyOf(parsed.value);
		const previous = seen.get(key);
		if (previous !== undefined) {
			errors.push({
				rowNumber,
				message: shape.duplicateMessage(key, previous),
			});
			continue;
		}

		seen.set(key, rowNumber);
		rows.push(parsed.value);
	}

	return { rows, errors };
}

// ── Tags ─────────────────────────────────────────────────────────────────────

export interface ParsedTagRow {
	rowNumber: number;
	tagId: string;
	groupId: string | null;
	memberNo: string | null;
}

export function parseTagCsv(text: string): ParseCsvResult<ParsedTagRow> {
	return parseCsv<ParsedTagRow>(text, {
		required: ["tagId"],
		known: ["tagId", "groupId", "memberNo"],
		parseRow: (get, rowNumber) => {
			const rawTagId = get("tagId");
			const tagId = parseTagId(rawTagId);
			if (!tagId) {
				return { ok: false, message: `Ogiltigt tagg-ID: "${rawTagId ?? ""}"` };
			}

			const refs = parseTagRefs({
				groupId: get("groupId"),
				memberNo: get("memberNo"),
			});
			if (!refs.ok) return { ok: false, message: refs.message };

			return { ok: true, value: { rowNumber, tagId, ...refs.value } };
		},
		keyOf: (row) => row.tagId,
		duplicateMessage: (key, first) =>
			`Tagg-ID ${key} förekommer flera gånger (även på rad ${first})`,
	});
}

// ── Groups ───────────────────────────────────────────────────────────────────

export interface ParsedGroupRow {
	rowNumber: number;
	groupId: string;
	name: string;
	lat: number | null;
	lng: number | null;
}

export function parseGroupCsv(text: string): ParseCsvResult<ParsedGroupRow> {
	return parseCsv<ParsedGroupRow>(text, {
		required: ["groupId", "name"],
		known: ["groupId", "name", "lat", "lng"],
		parseRow: (get, rowNumber) => {
			const rawGroupId = get("groupId");
			const groupId = parseReferenceNo(rawGroupId);
			if (!groupId) {
				return {
					ok: false,
					message: `Ogiltigt kårnummer: "${rawGroupId ?? ""}"`,
				};
			}

			const fields = parseGroupFields({
				name: get("name"),
				lat: get("lat"),
				lng: get("lng"),
			});
			if (!fields.ok) return { ok: false, message: fields.message };

			return { ok: true, value: { rowNumber, groupId, ...fields.value } };
		},
		keyOf: (row) => row.groupId,
		duplicateMessage: (key, first) =>
			`Kårnummer ${key} förekommer flera gånger (även på rad ${first})`,
	});
}

// ── Members ──────────────────────────────────────────────────────────────────

export interface ParsedMemberRow {
	rowNumber: number;
	memberNo: string;
	lat: number | null;
	lng: number | null;
}

export function parseMemberCsv(text: string): ParseCsvResult<ParsedMemberRow> {
	return parseCsv<ParsedMemberRow>(text, {
		required: ["memberNo"],
		known: ["memberNo", "lat", "lng"],
		parseRow: (get, rowNumber) => {
			const rawMemberNo = get("memberNo");
			const memberNo = parseReferenceNo(rawMemberNo);
			if (!memberNo) {
				return {
					ok: false,
					message: `Ogiltigt medlemsnummer: "${rawMemberNo ?? ""}"`,
				};
			}

			const coords = parseCoordinates({ lat: get("lat"), lng: get("lng") });
			if (!coords.ok) return { ok: false, message: coords.message };

			return { ok: true, value: { rowNumber, memberNo, ...coords.value } };
		},
		keyOf: (row) => row.memberNo,
		duplicateMessage: (key, first) =>
			`Medlemsnummer ${key} förekommer flera gånger (även på rad ${first})`,
	});
}
