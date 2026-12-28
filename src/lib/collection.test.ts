import { expect, it } from 'vitest';
import { collectionHref, matchesTags, selectedTags, toggleTag } from './collection';

it('keeps the plain collection URL when there are no filters', () => {
	expect(collectionHref({ q: '', tag: [] })).toBe('/');
});

it('carries title and ingredient searches and tags across recipe selections', () => {
	const filters = { q: 'soup & bread', tag: ['lunch + dinner'] };
	expect(collectionHref(filters, 'abc')).toBe('/recipes/abc?view=browse&q=soup+%26+bread&tag=lunch+%2B+dinner');
	expect(collectionHref(filters)).toBe('/?q=soup+%26+bread&tag=lunch+%2B+dinner');
});

it('round trips combined filters, only replacing conflicting calorie bands', () => {
	const tag = toggleTag(['chicken', '≤400 kcal/serving'], '600+ kcal/serving');
	const url = new URL(collectionHref({ q: '', tag }, 'a'), 'https://example.test');
	expect(selectedTags(url.searchParams)).toEqual(['chicken', '600+ kcal/serving']);
	expect(matchesTags(['chicken'], tag)).toBe(false);
	expect(matchesTags([...tag, 'lunch'], tag)).toBe(true);
	expect(toggleTag(tag, 'chicken')).toEqual(['600+ kcal/serving']);
});

it('keeps sauces available explicitly and out of meal and nutrition filters by default', () => {
	const tags = ['sauce', 'dinner', '≤400 kcal/serving'];
	expect(matchesTags(tags, [])).toBe(true);
	expect(matchesTags(tags, ['dinner'])).toBe(false);
	expect(matchesTags(tags, ['≤400 kcal/serving'])).toBe(false);
	expect(matchesTags(tags, ['sauce', '≤400 kcal/serving'])).toBe(true);
});
