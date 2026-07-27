import { Box, Container, Typography } from "@mui/material";
import {
	createFileRoute,
	type ErrorComponentProps,
	Outlet,
} from "@tanstack/react-router";
import { UserContext } from "#/lib/user-context";
import { getUserStatus } from "#/server/auth";

const UNAUTHORIZED = "unauthorized";

export const Route = createFileRoute("/_authenticated")({
	beforeLoad: async () => {
		const { user, tokenPresent } = await getUserStatus();
		// Token present but rejected → deny access
		if (tokenPresent && !user) throw new Error(UNAUTHORIZED);
		return { user };
	},
	errorComponent: ErrorBoundary,
	component: AuthenticatedLayout,
});

function ErrorBoundary({ error }: ErrorComponentProps) {
	const isAuthError = error instanceof Error && error.message === UNAUTHORIZED;

	return (
		<Box
			display="flex"
			flexDirection="column"
			alignItems="center"
			justifyContent="center"
			minHeight="100vh"
			gap={2}
			px={2}
			textAlign="center"
		>
			<Typography variant="h5" component="h1">
				{isAuthError ? "Inloggningen misslyckades" : "Något gick fel"}
			</Typography>
			<Typography variant="body1" color="text.secondary">
				{isAuthError
					? "Vi kunde inte verifiera din inloggning. Försök logga in igen."
					: "Ett oväntat fel inträffade. Försök igen om en stund."}
			</Typography>
		</Box>
	);
}

function AuthenticatedLayout() {
	const { user } = Route.useRouteContext();

	return (
		<UserContext.Provider value={user}>
			<Container maxWidth="lg" sx={{ mt: 2, mb: 4 }}>
				<Outlet />
			</Container>
		</UserContext.Provider>
	);
}
