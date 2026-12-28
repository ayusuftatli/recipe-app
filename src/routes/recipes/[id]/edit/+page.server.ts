import { error } from '@sveltejs/kit';
import { allTags, getRecipe } from '$lib/server/recipes';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const recipe = await getRecipe(params.id);
	if (!recipe) error(404, 'Recipe not found');
	return { recipe, allTags: await allTags() };
};
