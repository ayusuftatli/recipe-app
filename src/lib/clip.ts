import { replaceState } from '$app/navigation';
import { page } from '$app/state';
import { readCapture } from '@recipe-box/shared';

// Consume once. A fragment is never included in the initial HTTP request.
export function takeClip() {
	const hash = location.hash;
	if (!hash.startsWith('#clip=')) return undefined;
	// SvelteKit finishes hydrating the router after the initial onMount callbacks.
	queueMicrotask(() => replaceState(location.pathname + location.search, page.state));
	return readCapture(hash);
}
