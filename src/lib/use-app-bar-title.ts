import { useEffect } from "react";

/**
 * Set the shell app bar title. The app runs in an iframe inside j26-app; the
 * shell listens for `j26:appBar` messages from the same origin.
 */
export function useAppBarTitle(title: string): void {
	useEffect(() => {
		window.parent.postMessage(
			{ type: "j26:appBar", title },
			window.location.origin,
		);
	}, [title]);
}
