import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { type AppUser, verifyAndGetUser } from "#/lib/auth";

/** Cookie set by the j26-auth service on the shared origin. */
export const ACCESS_TOKEN_COOKIE = "j26-auth_access-token";

export const getUser = createServerFn({ method: "GET" }).handler(
	async (): Promise<AppUser | null> => {
		const token = getCookie(ACCESS_TOKEN_COOKIE);
		if (!token) return null;
		return verifyAndGetUser(token);
	},
);

/** Returns the user, distinguishing "no token" (anonymous) from "bad token" (unauthorized). */
export const getUserStatus = createServerFn({ method: "GET" }).handler(
	async (): Promise<{ user: AppUser | null; tokenPresent: boolean }> => {
		const token = getCookie(ACCESS_TOKEN_COOKIE);
		if (!token) return { user: null, tokenPresent: false };
		const user = await verifyAndGetUser(token);
		return { user, tokenPresent: true };
	},
);

export const requireUser = createServerFn({ method: "GET" }).handler(
	async (): Promise<AppUser> => {
		const token = getCookie(ACCESS_TOKEN_COOKIE);
		if (!token) throw new Response("Unauthorized", { status: 401 });
		const user = await verifyAndGetUser(token);
		if (!user) throw new Response("Forbidden", { status: 403 });
		return user;
	},
);
