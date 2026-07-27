import {
	Alert,
	Box,
	Button,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import {
	CoordinateFields,
	type CoordinateValues,
	coordinatesFrom,
	coordinatesToInput,
	validateCoordinates,
} from "#/components/coordinate-fields";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { deleteGroup, getGroup, updateGroup } from "#/server/lookups";

export const Route = createFileRoute(
	"/_authenticated/admin/groups/$groupNo/edit",
)({
	beforeLoad: ({ context }) => manageGuard(context.user),
	loader: ({ context, params }) =>
		context.canManage ? getGroup({ data: { groupNo: params.groupNo } }) : null,
	component: EditGroupPage,
});

function EditGroupPage() {
	useAppBarTitle("Redigera kår");
	const data = Route.useLoaderData();
	const navigate = useNavigate();

	const [name, setName] = useState(data?.group.name ?? "");
	const [coords, setCoords] = useState<CoordinateValues>(
		coordinatesFrom(data?.group ?? { lat: null, lng: null }),
	);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!data) return <AccessDenied />;
	const { group, tagCount } = data;

	const backToList = () =>
		navigate({ to: "/admin/groups", search: { q: "", page: 1 } });

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();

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
			await updateGroup({
				data: {
					groupNo: group.groupNo,
					name: name.trim(),
					...coordinatesToInput(coords),
				},
			});
			await backToList();
		} catch {
			setError("Kunde inte spara ändringarna. Försök igen.");
			setSubmitting(false);
		}
	}

	async function handleDelete() {
		const warning =
			tagCount > 0
				? `${tagCount} tagg(ar) pekar på den här kåren och blir olösta. Ta bort ändå?`
				: `Ta bort kåren ${group.groupNo}?`;
		if (!window.confirm(warning)) return;

		setSubmitting(true);
		try {
			await deleteGroup({ data: { groupNo: group.groupNo } });
			await backToList();
		} catch {
			setError("Kunde inte ta bort kåren. Försök igen.");
			setSubmitting(false);
		}
	}

	return (
		<Box maxWidth={600}>
			<Typography variant="h5" component="h1" gutterBottom>
				Redigera kår
			</Typography>
			<form onSubmit={handleSubmit}>
				<Stack spacing={3} mt={2}>
					<TextField
						label="Kårnummer"
						value={group.groupNo}
						fullWidth
						disabled
						helperText="Kårnummer kan inte ändras — det är vad taggar pekar på."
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
						helperText="Ändringen slår igenom på alla taggar i kåren."
					/>

					{tagCount > 0 && (
						<Alert severity="info">
							{tagCount} tagg(ar) pekar på den här kåren.
						</Alert>
					)}

					{error && <Typography color="error">{error}</Typography>}

					<Stack direction="row" spacing={2}>
						<Button type="submit" variant="contained" disabled={submitting}>
							{submitting ? "Sparar…" : "Spara"}
						</Button>
						<Button
							variant="outlined"
							disabled={submitting}
							onClick={() => void backToList()}
						>
							Avbryt
						</Button>
						<Box flexGrow={1} />
						<Button
							color="error"
							disabled={submitting}
							onClick={() => void handleDelete()}
						>
							Ta bort
						</Button>
					</Stack>
				</Stack>
			</form>
		</Box>
	);
}
