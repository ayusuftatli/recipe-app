import { recipeCollection } from './recipes';

export async function loadCollection(params: URLSearchParams) {
	const q = params.get('q') ?? '';
	return { q, ...await recipeCollection({ q }) };
}
