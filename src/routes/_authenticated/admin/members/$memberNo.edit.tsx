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
import { deleteMember, getMember, updateMember } from "#/server/lookups";

export const Route = createFileRoute(
	"/_authenticated/admin/members/$memberNo/edit",
)({
	beforeLoad: ({ context }) => manageGuard(context.user),
	loader: ({ context, params }) =>
		context.canManage
			? getMember({ data: { memberNo: params.memberNo } })
			: null,
	component: EditMemberPage,
});

function EditMemberPage() {
	useAppBarTitle("Redigera medlem");
	const data = Route.useLoaderData();
	const navigate = useNavigate();

	const [coords, setCoords] = useState<CoordinateValues>(
		coordinatesFrom(data?.member ?? { lat: null, lng: null }),
	);
	const [submitting, setSubmitting] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!data) return <AccessDenied />;
	const { member, tagCount } = data;

	const backToList = () =>
		navigate({ to: "/admin/members", search: { q: "", page: 1 } });

	async function handleSubmit(e: React.FormEvent) {
		e.preventDefault();

		const coordError = validateCoordinates(coords);
		if (coordError) {
			setError(coordError);
			return;
		}

		setSubmitting(true);
		setError(null);
		try {
			await updateMember({
				data: { memberNo: member.memberNo, ...coordinatesToInput(coords) },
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
				? `${tagCount} tagg(ar) pekar på den här medlemmen och blir olösta. Ta bort ändå?`
				: `Ta bort medlemmen ${member.memberNo}?`;
		if (!window.confirm(warning)) return;

		setSubmitting(true);
		try {
			await deleteMember({ data: { memberNo: member.memberNo } });
			await backToList();
		} catch {
			setError("Kunde inte ta bort medlemmen. Försök igen.");
			setSubmitting(false);
		}
	}

	return (
		<Box maxWidth={600}>
			<Typography variant="h5" component="h1" gutterBottom>
				Redigera medlem
			</Typography>
			<form onSubmit={handleSubmit}>
				<Stack spacing={3} mt={2}>
					<TextField
						label="Medlemsnummer"
						value={member.memberNo}
						fullWidth
						disabled
						helperText="Medlemsnummer kan inte ändras — det är vad taggar pekar på."
					/>
					<CoordinateFields
						values={coords}
						onChange={setCoords}
						disabled={submitting}
						helperText="Används när kåren saknar position."
					/>

					{tagCount > 0 && (
						<Alert severity="info">
							{tagCount} tagg(ar) pekar på den här medlemmen.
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
