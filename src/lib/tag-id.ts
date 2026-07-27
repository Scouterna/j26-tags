/**
 * RFID readers hand out the same UID in a dozen shapes — `04:a2:1b`,
 * `04-A2-1B`, `04 a2 1b`, `04a21b`. We store and look up exactly one canonical
 * form so all of those resolve to the same tag: uppercase, separators stripped.
 */
export function normalizeTagId(raw: string): string {
	return raw.replace(/[\s:.\-_]/g, "").toUpperCase();
}

/**
 * Whether a normalised tag id is plausible. Deliberately loose — we accept any
 * non-empty alphanumeric id rather than assuming a UID length, because the
 * event uses several tag types. Length is capped to keep junk out of the PK.
 */
export function isValidTagId(normalized: string): boolean {
	return /^[0-9A-Z]{4,64}$/.test(normalized);
}
