import SearchIcon from "@mui/icons-material/Search";
import SettingsIcon from "@mui/icons-material/Settings";
import {
	Box,
	Button,
	Card,
	CardContent,
	Chip,
	Divider,
	Link as MuiLink,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import { NfcScanButton } from "#/components/nfc-scan-button";
import { ButtonLink } from "#/components/router-link";
import { getCapabilities } from "#/lib/permissions";
import { normalizeTagId } from "#/lib/tag-id";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import { useOptionalUser } from "#/lib/user-context";
import { lookupTag } from "#/server/tags";

export const Route = createFileRoute("/_authenticated/")({
	component: LookupPage,
});

type LookupResult = Awaited<ReturnType<typeof lookupTag>>;

function LookupPage() {
	useAppBarTitle("Slå upp tagg");
	const user = useOptionalUser();
	const caps = getCapabilities(user?.roles ?? []);

	const [input, setInput] = useState("");
	const [result, setResult] = useState<LookupResult | null>(null);
	const [searching, setSearching] = useState(false);
	const [error, setError] = useState<string | null>(null);

	if (!caps.canLookup) return <AccessDenied />;

	async function search(rawTagId: string) {
		const tagId = normalizeTagId(rawTagId);
		if (tagId === "") return;

		setSearching(true);
		setError(null);
		setResult(null);
		try {
			setResult(await lookupTag({ data: { tagId } }));
		} catch (err) {
			setError(
				err instanceof Response && err.status === 400
					? "Det ser inte ut som ett giltigt tagg-ID."
					: "Sökningen misslyckades. Försök igen.",
			);
		} finally {
			setSearching(false);
		}
	}

	function handleSubmit(e: React.FormEvent) {
		e.preventDefault();
		void search(input);
	}

	function handleScan(tagId: string) {
		setInput(tagId);
		void search(tagId);
	}

	return (
		<Stack spacing={3}>
			<Stack
				direction={{ xs: "column", sm: "row" }}
				spacing={2}
				justifyContent="space-between"
				alignItems={{ sm: "flex-start" }}
			>
				<Box>
					<Typography variant="h5" component="h1" gutterBottom>
						Slå upp tagg
					</Typography>
					<Typography variant="body2" color="text.secondary">
						Skriv in eller skanna ett tagg-ID för att se vilken grupp taggen hör
						till.
					</Typography>
				</Box>
				{caps.canManage && (
					<ButtonLink
						to="/admin"
						search={{ q: "", group: "", page: 1 }}
						variant="outlined"
						startIcon={<SettingsIcon />}
						sx={{ flexShrink: 0 }}
					>
						Hantera taggar
					</ButtonLink>
				)}
			</Stack>

			<form onSubmit={handleSubmit}>
				<Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
					<TextField
						label="Tagg-ID"
						value={input}
						onChange={(e) => setInput(e.target.value)}
						fullWidth
						autoFocus
						autoComplete="off"
						placeholder="04:A2:1B eller 04A21B"
						// Without an explicit shrink the label sits on top of the
						// placeholder while the field is empty and unfocused.
						slotProps={{ inputLabel: { shrink: true } }}
					/>
					<Stack direction="row" spacing={1}>
						<Button
							type="submit"
							variant="contained"
							startIcon={<SearchIcon />}
							disabled={searching || normalizeTagId(input) === ""}
						>
							{searching ? "Söker…" : "Sök"}
						</Button>
						<NfcScanButton onScan={handleScan} />
					</Stack>
				</Stack>
			</form>

			{error && <Typography color="error">{error}</Typography>}

			{result && !result.tag && (
				<Card variant="outlined">
					<CardContent>
						<Typography variant="subtitle1" gutterBottom>
							Ingen tagg hittades
						</Typography>
						<Typography variant="body2" color="text.secondary">
							Tagg-ID <code>{result.tagId}</code> finns inte i registret.
							Kontrollera att du läst av rätt tagg.
						</Typography>
						{caps.canManage && (
							<Box mt={2}>
								<ButtonLink
									to="/admin/new"
									search={{ tagId: result.tagId }}
									variant="outlined"
									size="small"
								>
									Registrera den här taggen
								</ButtonLink>
							</Box>
						)}
					</CardContent>
				</Card>
			)}

			{result?.tag && (
				<TagResultCard tag={result.tag} canManage={caps.canManage} />
			)}
		</Stack>
	);
}

function TagResultCard({
	tag,
	canManage,
}: {
	tag: NonNullable<LookupResult["tag"]>;
	canManage: boolean;
}) {
	const hasCoordinates = tag.lat !== null && tag.lng !== null;

	return (
		<Card variant="outlined">
			<CardContent>
				<Stack spacing={2}>
					<Box>
						<Typography variant="overline" color="text.secondary">
							Tagg-ID
						</Typography>
						<Typography variant="h6" component="p" fontFamily="monospace">
							{tag.id}
						</Typography>
					</Box>

					<Divider />

					<Box>
						<Typography variant="overline" color="text.secondary">
							Grupp
						</Typography>
						<Typography variant="h6" component="p">
							{tag.group}
						</Typography>
						{tag.groupId && (
							<Chip
								label={`Grupp-ID: ${tag.groupId}`}
								size="small"
								sx={{ mt: 1 }}
							/>
						)}
					</Box>

					<Box>
						<Typography variant="overline" color="text.secondary">
							Position
						</Typography>
						{hasCoordinates ? (
							<Typography variant="body1">
								{tag.lat}, {tag.lng}{" "}
								<MuiLink
									href={`https://www.google.com/maps/search/?api=1&query=${tag.lat},${tag.lng}`}
									target="_blank"
									rel="noreferrer"
								>
									Visa på karta
								</MuiLink>
							</Typography>
						) : (
							<Typography variant="body2" color="text.secondary">
								Ingen position registrerad.
							</Typography>
						)}
					</Box>

					<Typography variant="caption" color="text.secondary">
						Senast uppdaterad {new Date(tag.updatedAt).toLocaleString("sv-SE")}
						{tag.updatedByName ? ` av ${tag.updatedByName}` : ""}
					</Typography>

					{canManage && (
						<Box>
							<ButtonLink
								to="/admin/$tagId/edit"
								params={{ tagId: tag.id }}
								variant="outlined"
								size="small"
							>
								Redigera
							</ButtonLink>
						</Box>
					)}
				</Stack>
			</CardContent>
		</Card>
	);
}
