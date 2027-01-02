import { afterEach, expect, it, vi } from 'vitest';
import { save, sitePermission } from './save';

const site = 'https://recipes.example';
const capture = { url: 'https://food.example/soup', kind: 'text', content: 'Soup', imageUrl: null } as const;

afterEach(() => vi.unstubAllGlobals());

it('requests only the configured site and sends the clip with the browser session', async () => {
	expect(sitePermission(site)).toEqual({ origins: [site + '/*'] });
	const fetch = vi.fn().mockResolvedValue(Response.json({ title: 'Soup', duplicate: false }));
	vi.stubGlobal('fetch', fetch);
	expect(await save(site, capture)).toEqual({ title: 'Soup', duplicate: false });
	expect(fetch).toHaveBeenCalledWith(site + '/api/clip', {
		method: 'POST', credentials: 'include', redirect: 'error',
		headers: { 'content-type': 'application/json', 'x-recipe-box-clip': '1' },
		body: JSON.stringify(capture)
	});
});

it('reports an expired session or incomplete recipe without retrying', async () => {
	const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }))
		.mockResolvedValueOnce(new Response(null, { status: 422 }));
	vi.stubGlobal('fetch', fetch);
	await expect(save(site, capture)).rejects.toThrow('Sign in');
	await expect(save(site, capture)).rejects.toThrow('No complete recipe');
	expect(fetch).toHaveBeenCalledTimes(2);
});
