import { afterEach, describe, expect, it, vi } from 'vitest';
import { appOrigin, captureUrl, readCapture, MAX_SOURCE_CHARS } from '@recipe-box/shared';
import { inspectTab } from './capture';

const origin = 'https://cookbook.example';
const url = 'https://example.org/recipe?a=1&b=2#method';
const metadata = '<script type="application/ld+json">{"@graph":[{"@type":"Recipe","name":"Çorba","image":"/soup.jpg","recipeIngredient":["1 onion"]}]}</script>';

function tab(overrides = {}, blocked = false) {
	const page = { url, title: 'Food blog', metadata, text: '1 onion', selection: '', ...overrides };
	vi.stubGlobal('browser', {
		tabs: { query: async () => [{ id: 7, url }] },
		scripting: { executeScript: async () => blocked ? [] : [{ result: page }] }
	});
}

afterEach(() => vi.unstubAllGlobals());

describe('Recipe Box Clipper', () => {
	it('captures a structured recipe and resolves its image', async () => {
		tab();
		const result = await inspectTab();
		expect(result).toMatchObject({ title: 'Çorba', count: 1, capture: { kind: 'json-ld', imageUrl: 'https://example.org/soup.jpg' } });
		const target = new URL(captureUrl(origin, result.capture));
		expect(target.pathname).toBe('/recipes/new');
		expect(target.search).toBe('');
		expect(readCapture(target.hash)).toEqual(result.capture);
	});
	it('prefers selected text over metadata and falls back to rendered text', async () => {
		tab({ selection: '½ tsp salt & pepper' });
		expect((await inspectTab()).capture).toMatchObject({ kind: 'text', content: '½ tsp salt & pepper' });
		tab({ metadata: '' });
		expect((await inspectTab()).capture).toEqual({ url, kind: 'text', content: '1 onion', imageUrl: null });
	});
	it('offers just the link when injection fails', async () => {
		tab({}, true);
		expect((await inspectTab()).capture).toEqual({ url });
		expect(readCapture(new URL(captureUrl(origin, { url })).hash)).toEqual({ url });
	});
	it('rejects invalid fragments and oversized or unsafe sources', () => {
		expect(readCapture('#clip=%')).toBeNull();
		for (const value of [
			{ url: 'javascript:alert(1)' }, { url: 'https://user:pass@example.org' },
			{ url, content: 'x'.repeat(MAX_SOURCE_CHARS + 1), kind: 'text', imageUrl: null },
			{ url, content: 'x', kind: 'text', imageUrl: 'file:///photo.jpg' }
		]) expect(readCapture('#clip=' + encodeURIComponent(JSON.stringify(value)))).toBeNull();
	});
	it('requires an HTTPS origin outside local development', () => {
		expect(appOrigin('http://localhost:5173/')).toBe('http://localhost:5173');
		expect(appOrigin(origin + '/')).toBe(origin);
		for (const value of ['http://example.org', origin + '/login', origin + '?next=foo', 'file:///tmp']) {
			expect(() => appOrigin(value)).toThrow();
		}
	});
});
