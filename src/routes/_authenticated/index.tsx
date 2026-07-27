import SearchIcon from "@mui/icons-material/Search";
import SettingsIcon from "@mui/icons-material/Settings";
import {
	Alert,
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
import type { ResolvedTag } from "#/lib/resolve-tag";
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
						Skriv in eller skanna ett tagg-ID för att se vilken kår taggen hör
						till.
					</Typography>
				</Box>
				{caps.canManage && (
					<ButtonLink
						to="/admin"
						search={{ q: "", groupNo: "", page: 1 }}
						variant="outlined"
						startIcon={<SettingsIcon />}
						sx={{ flexShrink: 0 }}
					>
						Hantera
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
	tag: ResolvedTag;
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
							{tag.tagId}
						</Typography>
					</Box>

					<Divider />

					{/* A tag stores only numbers. When the referenced group or member has
					    not been imported yet the number is still shown — it is the only
					    clue available, and hiding it would be worse than nothing. */}
					{tag.unresolved.length > 0 && (
						<Alert severity="warning">
							{tag.unresolved.includes("group") &&
							tag.unresolved.includes("member")
								? "Varken kåren eller medlemmen finns i registret ännu."
								: tag.unresolved.includes("group")
									? "Kåren finns inte i kårregistret ännu."
									: "Medlemmen finns inte i medlemsregistret ännu."}{" "}
							Numret visas nedan men namn och position saknas.
						</Alert>
					)}

					<Box>
						<Typography variant="overline" color="text.secondary">
							Kår
						</Typography>
						<Typography variant="h6" component="p">
							{tag.group ?? (tag.groupNo ? "Okänd kår" : "—")}
						</Typography>
						<Stack
							direction="row"
							spacing={1}
							mt={1}
							flexWrap="wrap"
							useFlexGap
						>
							{tag.groupNo && (
								<Chip label={`Kårnr: ${tag.groupNo}`} size="small" />
							)}
							{tag.memberNo && (
								<Chip label={`Medlemsnr: ${tag.memberNo}`} size="small" />
							)}
						</Stack>
					</Box>

					<Box>
						<Typography variant="overline" color="text.secondary">
							Position
						</Typography>
						{hasCoordinates ? (
							<>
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
								<Typography variant="caption" color="text.secondary">
									{tag.coordinateSource === "group"
										? "Kårens lägerplats"
										: "Medlemmens egen position"}
								</Typography>
							</>
						) : (
							<Typography variant="body2" color="text.secondary">
								Ingen position registrerad.
							</Typography>
						)}
					</Box>

					<Typography variant="caption" color="text.secondary">
						Senast uppdaterad {new Date(tag.updatedAt).toLocaleString("sv-SE")}
					</Typography>

					{canManage && (
						<Box>
							<ButtonLink
								to="/admin/$tagId/edit"
								params={{ tagId: tag.tagId }}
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
