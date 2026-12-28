export interface Filters {
	q: string;
	tag: string;
}

export function collectionHref({ q, tag }: Filters, id?: string): string {
	const params = new URLSearchParams();
	if (id) params.set('view', 'browse');
	if (q) params.set('q', q);
	if (tag) params.set('tag', tag);
	const path = id ? `/recipes/${id}` : '/';
	return params.size ? `${path}?${params}` : path;
}

/** Literal, case-insensitive search shared by the online and offline collection. */
export function matchesQuery(recipe: { title: string; ingredients: { name: string }[] }, needle: string): boolean {
	return !needle || recipe.title.toLowerCase().includes(needle)
		|| recipe.ingredients.some((i) => i.name.toLowerCase().includes(needle));
}
