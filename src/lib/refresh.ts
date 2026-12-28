import { invalidateAll } from '$app/navigation';
import { navigating } from '$app/state';

// Invalidating mid-navigation cancels the link click. Refresh the destination
// once it lands, since its data may have been preloaded before the write.
export async function refreshAfterNavigation(): Promise<void> {
	while (navigating.complete) {
		const pending = navigating.complete;
		try {
			await pending;
		} catch {
			// A newer click may have superseded the previous navigation.
			if (navigating.complete === pending) return;
		}
	}
	await invalidateAll();
}
