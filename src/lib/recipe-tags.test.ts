import { render } from 'svelte/server';
import { expect, it } from 'vitest';
import RecipeTags from './components/RecipeTags.svelte';
import { browseHref } from './filters';
import { BANDS } from './tags';

const props = {
	tags: ['italian', 'family favourite', 'under 30 min', BANDS[0]!, 'high protein'],
	totalMinutes: 25, partialCalories: true
};

it('links categories, personal tags and calculated nutrition to cookbook filters', () => {
	const html = render(RecipeTags, { props: { ...props, recipeId: 'recipe' } }).body;
	for (const tag of ['italian', 'family favourite', BANDS[0]!, 'high protein']) {
		expect(html).toContain(browseHref('', { tags: [tag] }));
	}
	expect(html).toContain('(partial)');
	expect(html).not.toContain('under 30 min');
});

it('shows tags offline without online links', () => {
	const html = render(RecipeTags, { props }).body;
	expect(html).toContain('italian');
	expect(html).toContain('high protein');
	expect(html).not.toContain('href=');
});
