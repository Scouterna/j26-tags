/// <reference types="vite/client" />

// This file is a global script (no imports/exports), so these declarations
// augment the global scope directly.

/**
 * Web NFC (`NDEFReader`) is Chrome-on-Android only and ships no TypeScript lib
 * definitions, so declare the slice we use. See src/components/nfc-scan-button.tsx.
 */
interface NDEFReadingEvent extends Event {
	serialNumber: string;
}

interface NDEFReaderInstance extends EventTarget {
	scan(options?: { signal?: AbortSignal }): Promise<void>;
	onreading: ((event: NDEFReadingEvent) => void) | null;
	onreadingerror: ((event: Event) => void) | null;
}

interface Window {
	NDEFReader?: new () => NDEFReaderInstance;
}
