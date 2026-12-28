import { selectedTags } from '$lib/collection';
import { json } from '@sveltejs/kit';
import { SaveRecipeRequest } from '$lib/schema';
import { readBody } from '$lib/server/http';
import { queueMatch } from '$lib/server/nutrition';
import { createRecipe, listRecipes } from '$lib/server/recipes';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	return json(
		await listRecipes({
			q: url.searchParams.get('q') ?? undefined,
			tag: selectedTags(url.searchParams),
			archived: url.searchParams.get('archived') === '1'
		})
	);
};

export const POST: RequestHandler = async ({ request }) => {
	const body = await readBody(request, SaveRecipeRequest);
	const id = await createRecipe(body.draft, body.tags, body.change_note);
	await queueMatch(id);
	return json({ id, version_number: 1 }, { status: 201 });
};
