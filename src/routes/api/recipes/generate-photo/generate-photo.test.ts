import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { POST } from './+server';
import { generateRecipeImage, hasRice } from '$lib/server/recipe-image';

const config = vi.hoisted(() => ({ OPENROUTER_API_KEY: 'test-key', IMAGE_MODEL: '' }));
vi.mock('$env/dynamic/private', () => ({ env: config }));
const recipe = {
	title: 'Spicy chicken noodles', servings: 2, yield_g: null,
	ingredients: [{ id: '1', name: 'udon', qty: 250, unit: 'g', grams: 250, grams_estimated: false }],
	steps: [{ id: '2', text: 'Stir-fry noodles with sauce.' }], notes: 'private note', source_url: 'https://private.example'
};
let client = 0;
function call(body: unknown = recipe, address = `test-${++client}`) {
	return POST({ request: new Request('https://app.example/api/recipes/generate-photo', { method: 'POST', body: JSON.stringify(body) }), getClientAddress: () => address } as Parameters<typeof POST>[0]);
}
async function provider() {
	const image = await sharp({ create: { width: 32, height: 24, channels: 3, background: '#ab6543' } }).png().toBuffer();
	return vi.fn().mockImplementation(async () => Response.json({ data: [{ b64_json: image.toString('base64') }] }));
}
afterEach(() => { vi.unstubAllGlobals(); config.OPENROUTER_API_KEY = 'test-key'; config.IMAGE_MODEL = ''; });

describe('recipe photo generation', () => {
	it('requests the selected model and settings, sends culinary information, and returns a square WebP', async () => {
		const request = await provider();
		vi.stubGlobal('fetch', request);
		const result = await call();
		expect(request).toHaveBeenCalledOnce();
		const [url, options] = request.mock.calls[0]!;
		expect(url).toBe('https://openrouter.ai/api/v1/images');
		expect(options.headers.authorization).toBe('Bearer test-key');
		const sent = JSON.parse(options.body);
		expect(sent).toMatchObject({ model: 'openai/gpt-image-2.5-flare', aspect_ratio: '1:1', quality: 'medium', background: 'auto', output_format: 'webp', output_compression: 85, response_format: 'b64_json', n: 1 });
		expect(sent.prompt).toContain(recipe.title);
		expect(sent.prompt).toContain('udon');
		expect(sent.prompt).toContain(recipe.steps[0]!.text);
		expect(sent.prompt).not.toContain(recipe.notes);
		expect(sent.prompt).not.toContain(recipe.source_url);
		expect(result.headers.get('content-type')).toBe('image/webp');
		expect(result.headers.get('cache-control')).toBe('no-store');
		expect(await sharp(Buffer.from(await result.arrayBuffer())).metadata()).toMatchObject({ format: 'webp', width: 1024, height: 1024 });
	});
	it.each(['rice', 'Basmati rice', 'Jasmine rice', 'cooked brown rice', 'Basmatireis', 'Vollkornreis', 'Pirinç', 'Baldo pirinç', 'arborio', 'arroz', 'riz', 'riso'])('detects rice grains: %s', name => {
		expect(hasRice({ ...recipe, ingredients: [{ ...recipe.ingredients[0]!, name }] })).toBe(true);
	});
	it.each(['rice vinegar', 'rice noodles', 'rice flour', 'rice paper', 'rice bran oil', 'cauliflower rice', 'Reisessig', 'Reisnudeln', 'Reismehl', 'pirinç unu', 'udon', 'chips', 'price'])('does not route rice-free dishes: %s', name => {
		expect(hasRice({ ...recipe, ingredients: [{ ...recipe.ingredients[0]!, name }] })).toBe(false);
	});
	it('automatically uses Nano Banana 3 for rice, with Gemini sizing and the same WebP result', async () => {
		const request = await provider();
		vi.stubGlobal('fetch', request);
		const result = await call({ ...recipe, ingredients: [...recipe.ingredients, { ...recipe.ingredients[0]!, id: 'rice', name: 'basmati rice' }] });
		const sent = JSON.parse(request.mock.calls[0]![1].body);
		expect(sent).toMatchObject({ model: 'google/gemini-nano-banana-3', aspect_ratio: '1:1', resolution: '1K', response_format: 'b64_json', n: 1 });
		for (const key of ['quality', 'background', 'output_format', 'output_compression']) expect(sent).not.toHaveProperty(key);
		expect(await sharp(Buffer.from(await result.arrayBuffer())).metadata()).toMatchObject({ format: 'webp', width: 1024, height: 1024 });
	});
	it('rejects incomplete drafts before calling the provider', async () => {
		const request = vi.fn(); vi.stubGlobal('fetch', request);
		await expect(call({ ...recipe, ingredients: [] })).rejects.toMatchObject({ status: 400 });
		expect(request).not.toHaveBeenCalled();
	});
	it('handles missing credentials, provider failures and malformed images', async () => {
		config.OPENROUTER_API_KEY = '';
		const request = vi.fn();
		await expect(generateRecipeImage(recipe, request)).rejects.toThrow('not configured');
		expect(request).not.toHaveBeenCalled();
		config.OPENROUTER_API_KEY = 'test-key';
		request.mockResolvedValueOnce(Response.json({ error: { message: 'Unavailable' } }, { status: 503 }));
		await expect(generateRecipeImage(recipe, request)).rejects.toThrow('Unavailable');
		request.mockResolvedValueOnce(Response.json({ data: [{ b64_json: 'bm90IGFuIGltYWdl' }] }));
		await expect(generateRecipeImage(recipe, request)).rejects.toThrow('invalid image');
	});
	it('prevents concurrent paid requests from the same client and releases the lock', async () => {
		const request = await provider();
		let release!: () => void;
		const gate = new Promise<void>(resolve => { release = resolve; });
		let started!: () => void;
		const entered = new Promise<void>(resolve => { started = resolve; });
		vi.stubGlobal('fetch', async (...args: []) => { started(); await gate; return request(...args); });
		const first = call(recipe, 'same-client');
		await entered;
		try {
			await expect(call(recipe, 'same-client')).rejects.toMatchObject({ status: 429 });
		} finally { release(); }
		await first;
		expect((await call(recipe, 'same-client')).status).toBe(200);
	});
});
