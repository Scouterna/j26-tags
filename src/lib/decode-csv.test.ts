import { describe, expect, it } from "vitest";
import { decodeCsvBytes, hasReplacementCharacters } from "./decode-csv";

const SAMPLE = "groupId;name\n1234;Bromma Scoutkår Ängen Öst";

function utf8(text: string): Uint8Array {
	return new TextEncoder().encode(text);
}

function withBom(bytes: Uint8Array): Uint8Array {
	return new Uint8Array([0xef, 0xbb, 0xbf, ...bytes]);
}

/** Windows-1252 and Latin-1 agree on å ä ö, so one byte per character. */
function windows1252(text: string): Uint8Array {
	return new Uint8Array([...text].map((ch) => ch.charCodeAt(0)));
}

function utf16(text: string, littleEndian: boolean): Uint8Array {
	const out = new Uint8Array(2 + text.length * 2);
	out[0] = littleEndian ? 0xff : 0xfe;
	out[1] = littleEndian ? 0xfe : 0xff;
	for (let i = 0; i < text.length; i++) {
		const code = text.charCodeAt(i);
		out[2 + i * 2] = littleEndian ? code & 0xff : code >> 8;
		out[3 + i * 2] = littleEndian ? code >> 8 : code & 0xff;
	}
	return out;
}

describe("decodeCsvBytes", () => {
	it("decodes plain UTF-8", () => {
		const result = decodeCsvBytes(utf8(SAMPLE));
		expect(result).toEqual({ text: SAMPLE, encoding: "utf-8" });
	});

	it("strips a UTF-8 BOM and reports it", () => {
		const result = decodeCsvBytes(withBom(utf8(SAMPLE)));
		expect(result).toEqual({ text: SAMPLE, encoding: "utf-8-bom" });
		expect(result.text.startsWith("groupId")).toBe(true);
	});

	it("decodes Windows-1252, which is what desktop Excel writes", () => {
		const result = decodeCsvBytes(windows1252(SAMPLE));
		expect(result).toEqual({ text: SAMPLE, encoding: "windows-1252" });
	});

	it("decodes UTF-16 in both byte orders", () => {
		expect(decodeCsvBytes(utf16(SAMPLE, true))).toEqual({
			text: SAMPLE,
			encoding: "utf-16le",
		});
		expect(decodeCsvBytes(utf16(SAMPLE, false))).toEqual({
			text: SAMPLE,
			encoding: "utf-16be",
		});
	});

	it("never mangles Swedish characters, whatever the encoding", () => {
		for (const bytes of [
			utf8(SAMPLE),
			withBom(utf8(SAMPLE)),
			windows1252(SAMPLE),
			utf16(SAMPLE, true),
			utf16(SAMPLE, false),
		]) {
			const { text } = decodeCsvBytes(bytes);
			expect(text).toContain("Scoutkår");
			expect(text).toContain("Ängen");
			expect(text).toContain("Öst");
			expect(hasReplacementCharacters(text)).toBe(false);
		}
	});

	it("accepts an ArrayBuffer as well as a Uint8Array", () => {
		const bytes = utf8(SAMPLE);
		const copy = new Uint8Array(bytes);
		expect(decodeCsvBytes(copy.buffer).text).toBe(SAMPLE);
	});

	it("handles a file with no non-ASCII bytes", () => {
		const ascii = "memberNo\n555001";
		expect(decodeCsvBytes(utf8(ascii))).toEqual({
			text: ascii,
			encoding: "utf-8",
		});
	});
});

describe("hasReplacementCharacters", () => {
	it("detects text already destroyed upstream", () => {
		// What arrives when someone decodes Windows-1252 bytes as UTF-8 elsewhere.
		const broken = new TextDecoder("utf-8").decode(windows1252(SAMPLE));
		expect(hasReplacementCharacters(broken)).toBe(true);
	});

	it("passes clean text", () => {
		expect(hasReplacementCharacters(SAMPLE)).toBe(false);
	});
});
