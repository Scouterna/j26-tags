import { Alert, AlertTitle } from "@mui/material";

/**
 * Shown when a user lacks the role for a page. The server enforces access
 * independently — this is only so the UI explains itself rather than failing.
 */
export function AccessDenied({ message }: { message?: string }) {
	return (
		<Alert severity="warning">
			<AlertTitle>Åtkomst nekad</AlertTitle>
			{message ??
				"Du har inte behörighet till den här sidan. Kontrollera att du är inloggad."}
		</Alert>
	);
}
