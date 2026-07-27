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
import { createMember } from "#/server/lookups";

export const Route = createFileRoute("/_authenticated/admin/members/new")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	component: NewMemberPage,
});

function NewMemberPage() {
	useAppBarTitle("Ny medlem");
	const { canManage } = Route.useRouteContext();
	const navigate = useNavigate();

	const [memberNo, setMemberNo] = useState("");
	const [coords, setCoords] = useState<CoordinateValues>(emptyCoordinates);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!canManage) return <AccessDenied />;

	const backToList = () =>
		navigate({ to: "/admin/members", search: { q: "", page: 1 } });

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();

		if (memberNo.trim() === "") {
			setError("Medlemsnummer måste anges.");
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
			await createMember({
				data: { memberNo: memberNo.trim(), ...coordinatesToInput(coords) },
			});
			await backToList();
		} catch (err) {
			setError(
				err instanceof Response && err.status === 409
					? `Medlemmen ${memberNo.trim()} finns redan.`
					: "Kunde inte spara medlemmen. Försök igen.",
			);
			setSubmitting(false);
		}
	}

	return (
		<Box maxWidth={600}>
			<Typography variant="h5" component="h1" gutterBottom>
				Ny medlem
			</Typography>
			<form onSubmit={handleSubmit}>
				<Stack spacing={3} mt={2}>
					<TextField
						label="Medlemsnummer"
						value={memberNo}
						onChange={(e) => setMemberNo(e.target.value)}
						required
						fullWidth
						autoFocus
						autoComplete="off"
						disabled={submitting}
						helperText="Numret taggar pekar på. Kan inte ändras efteråt."
					/>
					<CoordinateFields
						values={coords}
						onChange={setCoords}
						disabled={submitting}
						helperText="Medlemmens egen position. Används när kåren saknar position."
					/>

					{error && <Typography color="error">{error}</Typography>}

					<Stack direction="row" spacing={2}>
						<Button type="submit" variant="contained" disabled={submitting}>
							{submitting ? "Sparar…" : "Skapa medlem"}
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
