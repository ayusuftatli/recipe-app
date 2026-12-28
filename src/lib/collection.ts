import { BANDS, NUTRITION_TAGS } from './tags';

export interface Filters {
	q: string;
	tag: string[];
}

export function collectionHref({ q, tag }: Filters, id?: string): string {
	const params = new URLSearchParams();
	if (id) params.set('view', 'browse');
	if (q) params.set('q', q);
	for (const t of tag) params.append('tag', t);
	const path = id ? `/recipes/${id}` : '/';
	return params.size ? `${path}?${params}` : path;
}

/** Literal, case-insensitive search shared by the online and offline collection. */
export function matchesQuery(recipe: { title: string; ingredients: { name: string }[] }, needle: string): boolean {
	return !needle || recipe.title.toLowerCase().includes(needle)
		|| recipe.ingredients.some((i) => i.name.toLowerCase().includes(needle));
}

export function selectedTags(params: URLSearchParams): string[] {
	return [...new Set(params.getAll('tag').filter(Boolean))];
}

export function toggleTag(selected: string[], tag: string): string[] {
	if (selected.includes(tag)) return selected.filter((t) => t !== tag);
	return [...selected.filter((t) => !(BANDS.includes(tag) && BANDS.includes(t))), tag];
}

export function matchesTags(tags: string[], selected: string[]): boolean {
	if (tags.includes('sauce') && !selected.includes('sauce') &&
		selected.some((t) => NUTRITION_TAGS.includes(t) || ['breakfast', 'lunch', 'dinner'].includes(t))) return false;
	return selected.every((t) => tags.includes(t));
}
