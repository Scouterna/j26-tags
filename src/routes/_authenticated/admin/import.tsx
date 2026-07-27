import {
	Alert,
	Box,
	Button,
	Chip,
	FormControlLabel,
	Link as MuiLink,
	Paper,
	Radio,
	RadioGroup,
	Stack,
	Table,
	TableBody,
	TableCell,
	TableContainer,
	TableHead,
	TableRow,
	TextField,
	Typography,
} from "@mui/material";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AccessDenied } from "#/components/access-denied";
import { manageGuard } from "#/lib/route-guards";
import { useAppBarTitle } from "#/lib/use-app-bar-title";
import {
	commitImport,
	type ImportMode,
	type ImportPreview,
	previewImport,
} from "#/server/tags";

export const Route = createFileRoute("/_authenticated/admin/import")({
	beforeLoad: ({ context }) => manageGuard(context.user),
	component: ImportPage,
});

// Semicolons and comma decimals, matching public/exempel-taggar.csv — that is
// what Swedish Excel writes, and it opens the downloaded file in columns.
const EXAMPLE = `tagId;group;groupId;lat;lng
04:A2:1B;Bromma Scoutkår;1234;57,7089;11,9746
DEADBEEF;Funktionär;;;`;

/** Served from public/ under the app's base path. */
const EXAMPLE_FILE = "/_services/tags/exempel-taggar.csv";

function ImportPage() {
	useAppBarTitle("Importera taggar");
	const { canManage } = Route.useRouteContext();
	const navigate = useNavigate();

	const [csv, setCsv] = useState("");
	const [mode, setMode] = useState<ImportMode>("create-only");
	const [preview, setPreview] = useState<ImportPreview | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState<string | null>(null);

	if (!canManage) return <AccessDenied />;

	/** Server errors for this flow are Swedish operator-facing messages. */
	async function readServerError(err: unknown, fallback: string) {
		if (err instanceof Response) {
			const text = await err.text().catch(() => "");
			return text || fallback;
		}
		return fallback;
	}

	async function handleFile(file: File) {
		setCsv(await file.text());
		setPreview(null);
		setDone(null);
	}

	async function handlePreview() {
		setBusy(true);
		setError(null);
		setDone(null);
		try {
			setPreview(await previewImport({ data: { csv, mode } }));
		} catch (err) {
			setPreview(null);
			setError(await readServerError(err, "Kunde inte läsa filen."));
		} finally {
			setBusy(false);
		}
	}

	async function handleCommit() {
		setBusy(true);
		setError(null);
		try {
			const result = await commitImport({ data: { csv, mode } });
			setDone(
				`Importen klar: ${result.created} skapade, ${result.updated} uppdaterade, ${result.skipped} överhoppade.`,
			);
			setPreview(null);
			setCsv("");
		} catch (err) {
			setError(await readServerError(err, "Importen misslyckades."));
		} finally {
			setBusy(false);
		}
	}

	const hasErrors = (preview?.errors.length ?? 0) > 0;

	return (
		<Stack spacing={3}>
			<Box>
				<Typography variant="h5" component="h1" gutterBottom>
					Importera taggar
				</Typography>
				<Typography variant="body2" color="text.secondary">
					Klistra in eller välj en CSV-fil. Kolumnerna <code>tagId</code> och{" "}
					<code>group</code> krävs; <code>groupId</code>, <code>lat</code> och{" "}
					<code>lng</code> är valfria. Både <code>,</code> och <code>;</code>{" "}
					som avgränsare fungerar.
				</Typography>
				<Paper variant="outlined" sx={{ mt: 2, p: 2, overflowX: "auto" }}>
					<Typography component="pre" variant="caption" sx={{ m: 0 }}>
						{EXAMPLE}
					</Typography>
				</Paper>
				<MuiLink
					href={EXAMPLE_FILE}
					download
					variant="body2"
					sx={{ display: "inline-block", mt: 1 }}
				>
					Ladda ner exempelfil
				</MuiLink>
			</Box>

			<TextField
				label="CSV"
				value={csv}
				onChange={(e) => {
					setCsv(e.target.value);
					setPreview(null);
					setDone(null);
				}}
				multiline
				minRows={8}
				fullWidth
				disabled={busy}
				slotProps={{ htmlInput: { style: { fontFamily: "monospace" } } }}
			/>

			<Stack
				direction={{ xs: "column", sm: "row" }}
				spacing={2}
				alignItems={{ sm: "center" }}
			>
				<Button component="label" variant="outlined" disabled={busy}>
					Välj fil…
					<input
						type="file"
						accept=".csv,text/csv,text/plain"
						hidden
						onChange={(e) => {
							const file = e.target.files?.[0];
							if (file) void handleFile(file);
						}}
					/>
				</Button>
				<RadioGroup
					row
					value={mode}
					onChange={(e) => {
						setMode(e.target.value as ImportMode);
						setPreview(null);
					}}
				>
					<FormControlLabel
						value="create-only"
						control={<Radio />}
						label="Skapa endast nya"
					/>
					<FormControlLabel
						value="upsert"
						control={<Radio />}
						label="Uppdatera befintliga"
					/>
				</RadioGroup>
			</Stack>

			{error && <Alert severity="error">{error}</Alert>}
			{done && <Alert severity="success">{done}</Alert>}

			<Stack direction="row" spacing={2}>
				<Button
					variant="contained"
					onClick={() => void handlePreview()}
					disabled={busy || csv.trim() === ""}
				>
					{busy ? "Arbetar…" : "Förhandsgranska"}
				</Button>
				<Button
					variant="outlined"
					onClick={() =>
						void navigate({
							to: "/admin",
							search: { q: "", group: "", page: 1 },
						})
					}
					disabled={busy}
				>
					Tillbaka
				</Button>
			</Stack>

			{preview && <PreviewSection preview={preview} />}

			{preview && (
				<Box>
					{hasErrors ? (
						<Alert severity="error">
							Rätta felen ovan innan du importerar — hela importen körs som en
							transaktion och avbryts om någon rad är felaktig.
						</Alert>
					) : (
						<Button
							variant="contained"
							color="primary"
							onClick={() => void handleCommit()}
							disabled={busy || preview.rows.length === 0}
						>
							{busy
								? "Importerar…"
								: `Importera ${preview.counts.new + preview.counts.update} rad(er)`}
						</Button>
					)}
				</Box>
			)}
		</Stack>
	);
}

function PreviewSection({ preview }: { preview: ImportPreview }) {
	const statusLabel = {
		new: "Ny",
		update: "Uppdateras",
		skip: "Hoppas över",
	} as const;
	const statusColor = {
		new: "success",
		update: "info",
		skip: "default",
	} as const;

	return (
		<Stack spacing={2}>
			<Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
				<Chip label={`${preview.counts.new} nya`} color="success" />
				<Chip label={`${preview.counts.update} uppdateras`} color="info" />
				<Chip
					label={`${preview.counts.errors} fel`}
					color={preview.counts.errors > 0 ? "error" : "default"}
				/>
			</Stack>

			{preview.errors.length > 0 && (
				<Alert severity="error">
					<Stack component="ul" sx={{ m: 0, pl: 2 }}>
						{preview.errors.map((e) => (
							<li key={`${e.rowNumber}-${e.message}`}>
								Rad {e.rowNumber}: {e.message}
							</li>
						))}
					</Stack>
				</Alert>
			)}

			<TableContainer component={Paper} variant="outlined">
				<Table size="small">
					<TableHead>
						<TableRow>
							<TableCell>Rad</TableCell>
							<TableCell>Status</TableCell>
							<TableCell>Tagg-ID</TableCell>
							<TableCell>Grupp</TableCell>
							<TableCell>Grupp-ID</TableCell>
							<TableCell>Position</TableCell>
						</TableRow>
					</TableHead>
					<TableBody>
						{preview.rows.map((row) => (
							<TableRow key={row.tagId}>
								<TableCell>{row.rowNumber}</TableCell>
								<TableCell>
									<Chip
										size="small"
										label={statusLabel[row.status]}
										color={statusColor[row.status]}
									/>
								</TableCell>
								<TableCell sx={{ fontFamily: "monospace" }}>
									{row.tagId}
								</TableCell>
								<TableCell>
									{row.group}
									{row.currentGroup && row.currentGroup !== row.group && (
										<Typography
											variant="caption"
											color="text.secondary"
											display="block"
										>
											tidigare: {row.currentGroup}
										</Typography>
									)}
								</TableCell>
								<TableCell>{row.groupId ?? "—"}</TableCell>
								<TableCell>
									{row.lat !== null && row.lng !== null
										? `${row.lat}, ${row.lng}`
										: "—"}
								</TableCell>
							</TableRow>
						))}
					</TableBody>
				</Table>
			</TableContainer>
		</Stack>
	);
}
