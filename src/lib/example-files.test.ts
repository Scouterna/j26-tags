import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseGroupCsv, parseMemberCsv, parseTagCsv } from "#/lib/csv";
import { decodeCsvBytes, hasReplacementCharacters } from "#/lib/decode-csv";

/**
 * The downloadable samples in public/ are the first thing an operator opens in
 * Excel, so they must (a) parse, and (b) carry a UTF-8 BOM — without one Excel
 * falls back to the system codepage and mangles å ä ö, which then comes back to
 * us as a broken re-export.
 */

const cases = [
	{ file: "exempel-taggar.csv", parse: parseTagCsv, expectRows: 5 },
	{ file: "exempel-karer.csv", parse: parseGroupCsv, expectRows: 3 },
	{ file: "exempel-medlemmar.csv", parse: parseMemberCsv, expectRows: 4 },
] as const;

describe.each(cases)("public/$file", ({ file, parse, expectRows }) => {
	const bytes = readFileSync(`public/${file}`);

	it("starts with a UTF-8 BOM so Excel reads it correctly", () => {
		expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
	});

	it("decodes as UTF-8 and parses without errors", () => {
		const { text, encoding } = decodeCsvBytes(bytes);
		expect(encoding).toBe("utf-8-bom");
		expect(hasReplacementCharacters(text)).toBe(false);

		const { rows, errors } = parse(text);
		expect(errors).toEqual([]);
		expect(rows).toHaveLength(expectRows);
	});
});

describe("example group names survive a Windows-1252 round trip", () => {
	it("parses the same names Excel would write back", () => {
		const { text } = decodeCsvBytes(readFileSync("public/exempel-karer.csv"));
		const expected = parseGroupCsv(text).rows.map((r) => r.name);
		expect(expected).toContain("Bromma Scoutkår");

		// Re-encode the way desktop Excel's plain "CSV" export would, then read it
		// back through the decoder.
		const asExcelWould = Buffer.from(text, "latin1");
		const decoded = decodeCsvBytes(asExcelWould);
		expect(decoded.encoding).toBe("windows-1252");
		expect(parseGroupCsv(decoded.text).rows.map((r) => r.name)).toEqual(
			expected,
		);
	});
});
