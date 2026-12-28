import { loadCollection } from '$lib/server/collection';
import type { LayoutServerLoad } from './$types';

// This layout only depends on the filters. Switching recipe IDs reuses the list.
export const load: LayoutServerLoad = async ({ url }) => ({
	collection: url.searchParams.get('view') === 'browse' ? await loadCollection(url.searchParams) : null
});
