import { recipeCollection } from './recipes';

export async function loadCollection(params: URLSearchParams) {
	const q = params.get('q') ?? '';
	const tag = params.get('tag') ?? '';
	const { recipes, tags } = await recipeCollection({ q, tag });
	return { q, tag, recipes, tags };
}
