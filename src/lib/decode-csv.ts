/**
 * Decode an uploaded CSV file's bytes into text.
 *
 * `File.text()` always decodes as UTF-8, which is wrong for a large share of the
 * spreadsheets people actually upload: desktop Excel's "CSV (comma delimited)"
 * writes the system ANSI codepage (Windows-1252 in Sweden), and "Unicode text"
 * writes UTF-16. Decoding those as UTF-8 turns å ä ö into U+FFFD — the
 * replacement character, which users report as "question marks".
 *
 * Strategy, in order:
 *   1. A byte-order mark is authoritative — trust it.
 *   2. No BOM: try UTF-8 strictly. Real UTF-8 succeeds.
 *   3. Strict UTF-8 failed, so the bytes aren't UTF-8. Fall back to Windows-1252,
 *      which is a superset of Latin-1 and never fails — every byte maps to some
 *      character. That makes it a safe last resort.
 */

/** What the decoder concluded, so the UI can tell the operator. */
export type CsvEncoding =
	| "utf-8"
	| "utf-8-bom"
	| "utf-16le"
	| "utf-16be"
	| "windows-1252";

export interface DecodedCsv {
	text: string;
	encoding: CsvEncoding;
}

function startsWith(bytes: Uint8Array, prefix: number[]): boolean {
	if (bytes.length < prefix.length) return false;
	return prefix.every((b, i) => bytes[i] === b);
}

export function decodeCsvBytes(buffer: ArrayBuffer | Uint8Array): DecodedCsv {
	const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

	// 1. Byte-order marks.
	if (startsWith(bytes, [0xef, 0xbb, 0xbf])) {
		return {
			text: new TextDecoder("utf-8").decode(bytes.subarray(3)),
			encoding: "utf-8-bom",
		};
	}
	if (startsWith(bytes, [0xff, 0xfe])) {
		return {
			text: new TextDecoder("utf-16le").decode(bytes.subarray(2)),
			encoding: "utf-16le",
		};
	}
	if (startsWith(bytes, [0xfe, 0xff])) {
		return {
			text: new TextDecoder("utf-16be").decode(bytes.subarray(2)),
			encoding: "utf-16be",
		};
	}

	// 2. Strict UTF-8: throws on any invalid sequence, which is exactly the signal
	// we want rather than silently producing replacement characters.
	try {
		return {
			text: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
			encoding: "utf-8",
		};
	} catch {
		// 3. Not UTF-8 — assume the Windows codepage Excel writes.
		return {
			text: new TextDecoder("windows-1252").decode(bytes),
			encoding: "windows-1252",
		};
	}
}

/**
 * True when the text contains U+FFFD, meaning something upstream already decoded
 * these bytes with the wrong encoding and destroyed the characters. We cannot
 * recover them — the information is gone before the file reached us — so the UI
 * warns instead of importing mojibake into the database.
 */
export function hasReplacementCharacters(text: string): boolean {
	return text.includes("�");
}
