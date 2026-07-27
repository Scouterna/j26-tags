import {
	Alert,
	Box,
	Button,
	FormControlLabel,
	Link as MuiLink,
	Paper,
	Radio,
	RadioGroup,
	Stack,
	TextField,
	Typography,
} from "@mui/material";
import { type ReactNode, useState } from "react";
import {
	type CsvEncoding,
	decodeCsvBytes,
	hasReplacementCharacters,
} from "#/lib/decode-csv";

export type ImportMode = "create-only" | "upsert";

const ENCODING_LABELS: Record<CsvEncoding, string> = {
	"utf-8": "UTF-8",
	"utf-8-bom": "UTF-8",
	"utf-16le": "UTF-16",
	"utf-16be": "UTF-16",
	"windows-1252": "Windows-1252 (Excel-standard)",
};

export interface CsvImportPreview {
	rows: unknown[];
	errors: Array<{ rowNumber: number; message: string }>;
	counts: { new: number; update: number; errors: number };
}

export interface CsvImportCommitResult {
	created: number;
	updated: number;
	skipped: number;
}

/**
 * Shared preview-then-commit CSV import. Tags, groups and members all use it; the
 * caller supplies the help text, the example, and the two server calls, and renders
 * its own preview table since the columns differ per kind.
 */
export function CsvImportForm<P extends CsvImportPreview>({
	help,
	example,
	exampleFileUrl,
	onPreview,
	onCommit,
	renderPreview,
	onDone,
}: {
	help: ReactNode;
	example: string;
	exampleFileUrl?: string;
	onPreview: (csv: string, mode: ImportMode) => Promise<P>;
	onCommit: (csv: string, mode: ImportMode) => Promise<CsvImportCommitResult>;
	renderPreview: (preview: P) => ReactNode;
	onDone?: () => void;
}) {
	const [csv, setCsv] = useState("");
	const [mode, setMode] = useState<ImportMode>("create-only");
	const [preview, setPreview] = useState<P | null>(null);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState<string | null>(null);
	const [encodingNote, setEncodingNote] = useState<string | null>(null);
	const [mojibake, setMojibake] = useState(false);

	/** Server errors for this flow are Swedish operator-facing messages. */
	async function readServerError(err: unknown, fallback: string) {
		if (err instanceof Response) {
			const text = await err.text().catch(() => "");
			return text || fallback;
		}
		return fallback;
	}

	function reset() {
		setPreview(null);
		setDone(null);
	}

	/**
	 * Read the file's bytes and decode them ourselves. `File.text()` would assume
	 * UTF-8 and silently corrupt å ä ö in the Windows-1252 files desktop Excel
	 * produces.
	 */
	async function readFile(file: File) {
		const { text, encoding } = decodeCsvBytes(await file.arrayBuffer());
		setCsv(text);
		reset();
		setMojibake(hasReplacementCharacters(text));
		setEncodingNote(
			encoding === "utf-8" || encoding === "utf-8-bom"
				? null
				: `Filen lästes som ${ENCODING_LABELS[encoding]}. Kontrollera att å, ä och ö ser rätt ut nedan.`,
		);
	}

	async function handlePreview() {
		setBusy(true);
		setError(null);
		setDone(null);
		try {
			setPreview(await onPreview(csv, mode));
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
			const result = await onCommit(csv, mode);
			setDone(
				`Importen klar: ${result.created} skapade, ${result.updated} uppdaterade, ${result.skipped} överhoppade.`,
			);
			setPreview(null);
			setCsv("");
			onDone?.();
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
				<Typography variant="body2" color="text.secondary">
					{help}
				</Typography>
				<Paper variant="outlined" sx={{ mt: 2, p: 2, overflowX: "auto" }}>
					<Typography component="pre" variant="caption" sx={{ m: 0 }}>
						{example}
					</Typography>
				</Paper>
				{exampleFileUrl && (
					<MuiLink
						href={exampleFileUrl}
						download
						variant="body2"
						sx={{ display: "inline-block", mt: 1 }}
					>
						Ladda ner exempelfil
					</MuiLink>
				)}
			</Box>

			<TextField
				label="CSV"
				value={csv}
				onChange={(e) => {
					setCsv(e.target.value);
					reset();
					// Pasted text is already decoded by the browser, so only a file
					// upload can carry an encoding surprise.
					setEncodingNote(null);
					setMojibake(hasReplacementCharacters(e.target.value));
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
							if (file) void readFile(file);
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

			{encodingNote && <Alert severity="info">{encodingNote}</Alert>}

			{/* U+FFFD means the characters were already lost before the file reached
			    us — re-decoding cannot bring them back, so tell the operator how to
			    re-export rather than importing mojibake. */}
			{mojibake && (
				<Alert severity="warning">
					Filen innehåller tecken som redan förlorats (visas som �). Spara om
					filen från Excel med <strong>CSV UTF-8 (kommaavgränsad)</strong> —
					vanlig "CSV" förstör å, ä och ö.
				</Alert>
			)}

			{error && <Alert severity="error">{error}</Alert>}
			{done && <Alert severity="success">{done}</Alert>}

			<Box>
				<Button
					variant="contained"
					onClick={() => void handlePreview()}
					disabled={busy || csv.trim() === ""}
				>
					{busy ? "Arbetar…" : "Förhandsgranska"}
				</Button>
			</Box>

			{preview && renderPreview(preview)}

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

/** Shared error list, identical across the three import kinds. */
export function CsvErrorList({
	errors,
}: {
	errors: Array<{ rowNumber: number; message: string }>;
}) {
	if (errors.length === 0) return null;
	return (
		<Alert severity="error">
			<Stack component="ul" sx={{ m: 0, pl: 2 }}>
				{errors.map((e) => (
					<li key={`${e.rowNumber}-${e.message}`}>
						Rad {e.rowNumber}: {e.message}
					</li>
				))}
			</Stack>
		</Alert>
	);
}
