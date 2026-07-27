import { timingSafeEqual } from "node:crypto";

/**
 * Static-key auth for the read-only machine API.
 *
 * Machine clients (RFID readers, checkpoint apps) have no Keycloak session, so
 * they authenticate with a single shared key from `TAGS_API_KEY`. This is
 * entirely separate from the cookie/JWT path: a valid JWT does not open these
 * endpoints, and the API key does not open the UI or `/api/me`.
 */

function readPresentedKey(request: Request): string | null {
	const authorization = request.headers.get("authorization");
	if (authorization?.toLowerCase().startsWith("bearer ")) {
		return authorization.slice(7).trim();
	}
	const headerKey = request.headers.get("x-api-key");
	if (headerKey) return headerKey.trim();
	return null;
}

function keysMatch(presented: string, expected: string): boolean {
	const a = Buffer.from(presented, "utf8");
	const b = Buffer.from(expected, "utf8");
	// timingSafeEqual throws on length mismatch, and the length itself is not
	// worth protecting, so compare it up front.
	if (a.length !== b.length) return false;
	return timingSafeEqual(a, b);
}

/**
 * Throws a `Response` unless the request carries the correct API key. An unset
 * `TAGS_API_KEY` is a 500, never an open endpoint.
 */
export function requireApiKey(request: Request): void {
	const expected = process.env.TAGS_API_KEY;
	if (!expected) {
		console.error("[api-key] TAGS_API_KEY is not configured");
		throw new Response("Server misconfigured", { status: 500 });
	}

	const presented = readPresentedKey(request);
	if (!presented || !keysMatch(presented, expected)) {
		throw new Response("Unauthorized", { status: 401 });
	}
}
