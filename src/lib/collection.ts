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
