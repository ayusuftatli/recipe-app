import { appOrigin, Capture } from '@recipe-box/shared';

export function sitePermission(origin: string) {
	const url = new URL(appOrigin(origin));
	return { origins: [url.protocol + '//' + url.hostname + '/*'] };
}

export async function save(origin: string, capture: Capture) {
	const response = await fetch(appOrigin(origin) + '/api/clip', {
		method: 'POST', credentials: 'include', redirect: 'error',
		headers: { 'content-type': 'application/json', 'x-recipe-box-clip': '1' },
		body: JSON.stringify(Capture.parse(capture))
	});
	if (response.status === 401) throw new Error('Sign in to Recipe Box in Firefox, then click again.');
	if (response.status === 422) throw new Error('No complete recipe found. Select the ingredients and steps, then try again.');
	if (response.status === 429) throw new Error('Too many imports. Try again later.');
	if (!response.ok) throw new Error('Recipe Box could not save this recipe. Try again later.');
	const result = await response.json();
	if (typeof result?.title !== 'string' || typeof result.duplicate !== 'boolean') throw new Error('Unexpected Recipe Box response.');
	return { title: result.title as string, duplicate: result.duplicate as boolean };
}
