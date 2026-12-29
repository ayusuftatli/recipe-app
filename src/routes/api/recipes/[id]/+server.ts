import { error, json } from '@sveltejs/kit';
import { PatchRecipeRequest, SaveRecipeRequest } from '$lib/schema';
import { readBody } from '$lib/server/http';
import { queueMatch } from '$lib/server/nutrition';
import { getRecipe, patchRecipe, saveRecipe } from '$lib/server/recipes';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
	const recipe = await getRecipe(params.id);
	if (!recipe) error(404, 'Recipe not found');
	return json(recipe);
};

/** Saves an edit: inserts a new version if the content changed. */
export const PUT: RequestHandler = async ({ params, request }) => {
	const body = await readBody(request, SaveRecipeRequest);
	const result = await saveRecipe(params.id, body.draft, body.tags, body.change_note, body);
	if (!result) error(404, 'Recipe not found');
	await queueMatch(params.id);
	return json(result);
};

/** Updates tags, archive state and personal experience without creating a version. */
export const PATCH: RequestHandler = async ({ params, request }) => {
	const body = await readBody(request, PatchRecipeRequest);
	if (!await patchRecipe(params.id, body)) error(404, 'Recipe not found');
	return json({ ok: true });
};
