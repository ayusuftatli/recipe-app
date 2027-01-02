import { beforeEach, expect, it, vi } from 'vitest';
import { POST } from './+server';

const mocks = vi.hoisted(() => ({
	recipeBySource: vi.fn(), createRecipe: vi.fn(), runAssistant: vi.fn(), queueMatch: vi.fn(),
	fetchImage: vi.fn(), fetchRecipeSource: vi.fn(), savePhoto: vi.fn(), deletePhoto: vi.fn()
}));
vi.mock('$lib/server/recipes', () => mocks);
vi.mock('$lib/server/nutrition', () => mocks);
vi.mock('$lib/server/photos', () => mocks);
vi.mock('$lib/server/fetch-page', () => ({ ...mocks, FetchPageError: class extends Error {} }));
vi.mock('$lib/server/llm', () => ({ ...mocks, LlmError: class extends Error {} }));

const url = 'https://food.example/soup';
const clip = { url, content: 'Soup with carrots', kind: 'text', imageUrl: 'https://food.example/photo' };
const draft = {
	title: 'Soup', servings: 2, yield_g: null, steps: [{ id: 's', text: 'Cook.' }],
	ingredients: [{ id: 'i', name: 'carrots', qty: 100, unit: 'g', grams: null, grams_estimated: false }]
};
async function submit(body: unknown = clip, header = '1') {
	const request = new Request('https://app.example/api/clip', {
		method: 'POST', headers: { 'content-type': 'application/json', 'x-recipe-box-clip': header },
		body: JSON.stringify(body)
	});
	const response = await POST({ request, getClientAddress: () => 'local' } as Parameters<typeof POST>[0]);
	return response.json();
}

beforeEach(() => {
	vi.resetAllMocks();
	mocks.createRecipe.mockResolvedValue('new');
	mocks.fetchImage.mockResolvedValue(Buffer.from('image'));
	mocks.savePhoto.mockResolvedValue('photo');
	mocks.queueMatch.mockResolvedValue(true);
	mocks.runAssistant.mockResolvedValue({ ok: true, reply: { draft, categories: ['soup'], total_minutes: 45 } });
});

it('saves once for simultaneous requests and preserves source, metadata and photo', async () => {
	const results = await Promise.all([submit(), submit()]);
	expect(results.map(r => r.duplicate).sort()).toEqual([false, true]);
	expect(mocks.runAssistant).toHaveBeenCalledTimes(1);
	expect(mocks.fetchRecipeSource).not.toHaveBeenCalled();
	expect(mocks.createRecipe).toHaveBeenCalledTimes(1);
	expect(mocks.createRecipe).toHaveBeenCalledWith(
		expect.objectContaining({ source_url: url, title: 'Soup', ingredients: [expect.objectContaining({ grams: 100 })] }),
		['soup'], undefined, { totalMinutes: 45, photoPath: 'photo' }
	);
	expect(mocks.queueMatch).toHaveBeenCalledWith('new');
});

it('skips existing recipes without a model call', async () => {
	mocks.recipeBySource.mockResolvedValue({ id: 'saved', title: 'Soup' });
	expect(await submit()).toMatchObject({ duplicate: true, id: 'saved' });
	expect(mocks.runAssistant).not.toHaveBeenCalled();
	expect(mocks.createRecipe).not.toHaveBeenCalled();
});

it('rejects invalid requests and incomplete recipes before writing', async () => {
	await expect(submit(clip, '')).rejects.toMatchObject({ status: 415 });
	await expect(submit({ url: 'file:///private' })).rejects.toMatchObject({ status: 400 });
	mocks.runAssistant.mockResolvedValue({ ok: true, reply: { draft: { ...draft, steps: [] } } });
	await expect(submit()).rejects.toMatchObject({ status: 422 });
	expect(mocks.createRecipe).not.toHaveBeenCalled();
});

it('supports link saves and still saves if the photo is unavailable', async () => {
	mocks.fetchRecipeSource.mockResolvedValue(clip);
	mocks.fetchImage.mockResolvedValue(null);
	expect(await submit({ url })).toMatchObject({ duplicate: false, id: 'new' });
	expect(mocks.fetchRecipeSource).toHaveBeenCalledWith(new URL(url));
	expect(mocks.savePhoto).not.toHaveBeenCalled();
});
