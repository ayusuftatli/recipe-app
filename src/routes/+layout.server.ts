import { listChapters } from '$lib/server/chapters';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals, url }) => ({
	chapters: url.pathname === '/offline' || url.pathname === '/login' || !locals.authenticated ? [] : await listChapters()
});
