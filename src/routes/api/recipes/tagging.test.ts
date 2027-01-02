import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'svelte/server';
import RecipeTags from '$lib/components/RecipeTags.svelte';
import { browseHref } from '$lib/filters';
import { CATEGORY_GROUPS, CATEGORIES } from '$lib/categories';
import { POST as assist } from '../assistant/+server';
import { POST, GET } from './+server';

const storage = vi.hoisted(() => ({ createRecipe: vi.fn(), listRecipes: vi.fn() }));
vi.mock('$env/dynamic/private', () => ({ env: { OPENROUTER_API_KEY: 'test', LLM_MODEL: 'test' } }));
vi.mock('$lib/server/recipes', () => storage);
vi.mock('$lib/server/chapters', () => ({ listChapters: vi.fn() }));
vi.mock('$lib/server/nutrition', () => ({ queueMatch: vi.fn() }));

const draft = {
	title: 'Turkish egg salad', servings: 2, yield_g: null,
	ingredients: [{ id: 'egg', name: 'eggs', qty: 4, unit: 'piece', grams: 200, grams_estimated: true }],
	steps: [{ id: 'boil', text: 'Boil the eggs, peel, chop and season.' }]
};
const categories = ['lunch', 'salad', 'eggs', 'vegetarian', 'turkish', 'stovetop'];
function provider(output: unknown) {
	const fetch = vi.fn().mockResolvedValue(Response.json({ choices: [{ message: { content: JSON.stringify(output) } }] }));
	vi.stubGlobal('fetch', fetch);
	return fetch;
}
async function save(body: object) {
	storage.createRecipe.mockResolvedValue('new');
	const request = new Request('https://app.example/api/recipes', { method: 'POST', body: JSON.stringify(body) });
	const result = await POST({ request } as Parameters<typeof POST>[0]);
	expect(result.status).toBe(201);
	return storage.createRecipe.mock.calls[0]![1] as string[];
}
afterEach(() => {
	vi.unstubAllGlobals();
	vi.clearAllMocks();
});

it('carries all six filter groups through text import, save, detail links and cookbook filtering', async () => {
	const fetch = provider({ reply: 'Imported', draft, categories, total_minutes: 20, is_sauce: false });
	const form = new FormData();
	form.set('message', 'Turkish egg salad for two. Boil four eggs, peel, chop and season. Total 20 minutes.');
	const request = new Request('https://app.example/api/assistant', { method: 'POST', body: form });
	const response = await assist({ request, getClientAddress: () => 'local' } as Parameters<typeof assist>[0]);
	const imported = await response.json();
	expect(imported.ok).toBe(true);
	const sent = JSON.parse(fetch.mock.calls[0]![1].body);
	expect(sent.response_format.json_schema.schema.properties.categories.items.enum).toEqual(CATEGORIES);
	const tags = await save({ draft: imported.draft, ...imported.hints });
	expect(fetch).toHaveBeenCalledTimes(1);
	expect(tags).toEqual([...categories, 'under 30 min']);
	const html = render(RecipeTags, { props: { tags, recipeId: 'new', totalMinutes: 20 } }).body;
	storage.listRecipes.mockResolvedValue([{ id: 'new', tags }, { id: 'other', tags: ['soup'] }]);
	for (const values of Object.values(CATEGORY_GROUPS)) {
		const tag = categories.find(t => values.includes(t))!;
		const href = browseHref('', { tags: [tag] });
		expect(html).toContain(href);
		const url = new URL(href, 'https://app.example');
		const rows = await GET({ url } as Parameters<typeof GET>[0]);
		expect(await rows.json()).toEqual([{ id: 'new', tags }]);
	}
});

it('fills only empty groups for manual entry and retains personal tags', async () => {
	provider({ categories, is_sauce: false });
	const tags = await save({ draft, tags: ['breakfast', 'favourite'], autoTag: true });
	expect(tags).toEqual(['breakfast', 'favourite', 'salad', 'eggs', 'vegetarian', 'turkish', 'stovetop']);
});

it('saves manual input without contacting AI when disabled', async () => {
	const fetch = provider({});
	expect(await save({ draft, tags: ['favourite'], autoTag: false })).toEqual(['favourite']);
	expect(fetch).not.toHaveBeenCalled();
});

it('still saves manual input when the AI service is unreachable', async () => {
	const fetch = vi.fn().mockRejectedValue(new Error('Offline'));
	vi.stubGlobal('fetch', fetch);
	expect(await save({ draft, tags: ['breakfast'], autoTag: true })).toEqual(['breakfast']);
	expect(fetch).toHaveBeenCalledOnce();
});
