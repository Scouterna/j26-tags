import NfcIcon from "@mui/icons-material/Nfc";
import { Button, Tooltip } from "@mui/material";
import { useEffect, useState } from "react";
import { normalizeTagId } from "#/lib/tag-id";

/**
 * Reads a tag's UID with Web NFC. Chrome on Android only — everywhere else the
 * button simply doesn't render, so typing the id by hand remains the path that
 * always works.
 *
 * `scan()` needs a user gesture and a secure context; a button click on
 * local.j26.se / app.j26.se satisfies both.
 */
export function NfcScanButton({ onScan }: { onScan: (tagId: string) => void }) {
	const [supported, setSupported] = useState(false);
	const [scanning, setScanning] = useState(false);
	const [error, setError] = useState<string | null>(null);

	// Feature-detect after mount so SSR and the client agree on the first render.
	useEffect(() => {
		setSupported(typeof window !== "undefined" && "NDEFReader" in window);
	}, []);

	if (!supported) return null;

	async function handleClick() {
		const Reader = window.NDEFReader;
		if (!Reader) return;

		setError(null);
		setScanning(true);
		try {
			const reader = new Reader();
			reader.onreadingerror = () => {
				setError("Kunde inte läsa taggen. Försök igen.");
				setScanning(false);
			};
			reader.onreading = (event) => {
				setScanning(false);
				onScan(normalizeTagId(event.serialNumber));
			};
			await reader.scan();
		} catch {
			setError("NFC-läsning nekades eller är inte tillgänglig.");
			setScanning(false);
		}
	}

	return (
		<Tooltip title={error ?? "Läs taggen med telefonens NFC"}>
			<Button
				variant="outlined"
				startIcon={<NfcIcon />}
				onClick={handleClick}
				disabled={scanning}
				color={error ? "error" : "primary"}
			>
				{scanning ? "Håll mot taggen…" : "Skanna"}
			</Button>
		</Tooltip>
	);
}
