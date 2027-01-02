import { error } from '@sveltejs/kit';
import { RecipeDraft } from '$lib/schema';
import { readBody } from '$lib/server/http';
import { createRateLimiter } from '$lib/server/rate-limit';
import { generateRecipeImage, RecipeImageError } from '$lib/server/recipe-image';
import type { RequestHandler } from './$types';

const limiter = createRateLimiter(20, 60 * 60 * 1000);
const inFlight = new Set<string>();

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	const recipe = await readBody(request, RecipeDraft);
	if (!recipe.ingredients.length || !recipe.steps.length) error(400, 'Add ingredients and cooking steps before generating a photo.');
	if (JSON.stringify(recipe).length > 40_000) error(400, 'The recipe is too long for image generation.');
	const client = getClientAddress();
	if (inFlight.has(client)) error(429, 'An image is already being generated.');
	if (!limiter.hit(client)) error(429, 'Too many image requests. Try again later.');
	inFlight.add(client);
	try {
		const image = await generateRecipeImage(recipe);
		return new Response(new Uint8Array(image), { headers: { 'content-type': 'image/webp', 'cache-control': 'no-store' } });
	} catch (e) {
		if (e instanceof RecipeImageError) error(502, e.message);
		throw e;
	} finally {
		inFlight.delete(client);
	}
};
