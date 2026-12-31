import { createRawSnippet } from 'svelte';
import { render } from 'svelte/server';
import { expect, it, vi } from 'vitest';
import Filters from './components/Filters.svelte';

vi.mock('./filter-menu', () => ({ getFilterMenu: () => ({}) }));

function panel(persistent: boolean) {
	return render(Filters, { props: {
		persistent, rows: [], chapters: [], value: {}, change: () => {},
		children: createRawSnippet(() => ({ render: () => '<div></div>' }))
	} }).body;
}

it('renders pinned filters before recipes load, without a dismiss action', () => {
	const html = panel(true);
	expect(html).toContain('aria-label="Recipe filters"');
	expect(html).toContain('Nutrition per serving');
	expect(html).toContain('Minimum rating');
	expect(html).not.toContain('Close filters');
	expect(html).not.toContain('>Done<');
});

it('keeps filters collapsed initially in unpinned views', () => {
	expect(panel(false)).not.toContain('Nutrition per serving');
});
