import { Box, Button, Stack, TextField, Typography } from "@mui/material";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import {
	CoordinateFields,
	type CoordinateValues,
	coordinatesToInput,
	emptyCoordinates,
	validateCoordinates,
} from "#/components/coordinate-fields";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { createGroup } from "#/server/lookups";

export const Route = createFileRoute("/_authenticated/admin/groups/new")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	component: NewGroupPage,
});

function NewGroupPage() {
	useAppBarTitle("Ny kår");
	const { canManage } = Route.useRouteContext();
	const navigate = useNavigate();

	const [groupNo, setGroupNo] = useState("");
	const [name, setName] = useState("");
	const [coords, setCoords] = useState<CoordinateValues>(emptyCoordinates);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!canManage) return <AccessDenied />;

	const backToList = () =>
		navigate({ to: "/admin/groups", search: { q: "", page: 1 } });

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();

		if (groupNo.trim() === "") {
			setError("Kårnummer måste anges.");
			return;
		}
		if (name.trim() === "") {
			setError("Kårnamn måste anges.");
			return;
		}
		const coordError = validateCoordinates(coords);
		if (coordError) {
			setError(coordError);
			return;
		}

		setSubmitting(true);
		setError(null);
		try {
			await createGroup({
				data: {
					groupNo: groupNo.trim(),
					name: name.trim(),
					...coordinatesToInput(coords),
				},
			});
			await backToList();
		} catch (err) {
			setError(
				err instanceof Response && err.status === 409
					? `Kåren ${groupNo.trim()} finns redan.`
					: "Kunde inte spara kåren. Försök igen.",
			);
			setSubmitting(false);
		}
	}

	return (
		<Box maxWidth={600}>
			<Typography variant="h5" component="h1" gutterBottom>
				Ny kår
			</Typography>
			<form onSubmit={handleSubmit}>
				<Stack spacing={3} mt={2}>
					<TextField
						label="Kårnummer"
						value={groupNo}
						onChange={(e) => setGroupNo(e.target.value)}
						required
						fullWidth
						autoFocus
						autoComplete="off"
						disabled={submitting}
						helperText="Numret taggar pekar på. Kan inte ändras efteråt."
					/>
					<TextField
						label="Kårnamn"
						value={name}
						onChange={(e) => setName(e.target.value)}
						required
						fullWidth
						disabled={submitting}
					/>
					<CoordinateFields
						values={coords}
						onChange={setCoords}
						disabled={submitting}
						helperText="Kårens lägerplats. Används för alla taggar i kåren."
					/>

					{error && <Typography color="error">{error}</Typography>}

					<Stack direction="row" spacing={2}>
						<Button type="submit" variant="contained" disabled={submitting}>
							{submitting ? "Sparar…" : "Skapa kår"}
						</Button>
						<Button
							variant="outlined"
							disabled={submitting}
							onClick={() => void backToList()}
						>
							Avbryt
						</Button>
					</Stack>
				</Stack>
			</form>
		</Box>
	);
}
