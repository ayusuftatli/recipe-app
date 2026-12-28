import { allTags, listRecipes } from './recipes';

export async function loadCollection(params: URLSearchParams) {
	const q = params.get('q') ?? '';
	const tag = params.get('tag') ?? '';
	const [recipes, tags] = await Promise.all([listRecipes({ q, tag: tag || undefined }), allTags()]);
	return { q, tag, recipes, tags };
}
