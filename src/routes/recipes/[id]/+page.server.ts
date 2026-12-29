import { error, fail } from '@sveltejs/kit';
import { nutrientsByFood } from '$lib/nutrition';
import { recipeTags } from '$lib/tags';
import { getFoods } from '$lib/server/foods';
import { queueMatch } from '$lib/server/nutrition';
import { getRecipe, patchRecipe } from '$lib/server/recipes';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const recipe = await getRecipe(params.id);
	if (!recipe) error(404, 'Recipe not found');
	const foods = await getFoods(recipe.current.ingredients.flatMap((i) => (i.food_id ? [i.food_id] : [])));
	// Nutrition matching runs in the background; the page shows what is there and refreshes when it is done.
	const display = recipeTags(recipe.current, recipe.tags, nutrientsByFood(foods), recipe.autoSauce);
	return { recipe, foods, display, matching: await queueMatch(recipe.id) };
};

export const actions: Actions = {
	archive: async ({ params }) => {
		if (!await patchRecipe(params.id, { archived: true })) return fail(404);
	},
	unarchive: async ({ params }) => {
		if (!await patchRecipe(params.id, { archived: false })) return fail(404);
	}
};
