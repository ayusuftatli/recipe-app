import { expect, it } from 'vitest';
import { collectionHref } from './collection';

it('keeps the plain collection URL when there are no filters', () => {
	expect(collectionHref({ q: '', tag: '' })).toBe('/');
});

it('carries title and ingredient searches and tags across recipe selections', () => {
	const filters = { q: 'soup & bread', tag: 'lunch + dinner' };
	expect(collectionHref(filters, 'abc')).toBe('/recipes/abc?view=browse&q=soup+%26+bread&tag=lunch+%2B+dinner');
	expect(collectionHref(filters)).toBe('/?q=soup+%26+bread&tag=lunch+%2B+dinner');
});
