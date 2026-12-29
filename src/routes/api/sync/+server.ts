import { listChapters } from '$lib/server/chapters';
import { json } from '@sveltejs/kit';
import { addDays } from '$lib/dates';
import { earliestToday, groceryData } from '$lib/server/grocery';
import { listPlan } from '$lib/server/plan';
import { listCurrentRecipes } from '$lib/server/recipes';
import type { OfflineSync } from '$lib/types';
import type { RequestHandler } from './$types';

// How far ahead the plan is kept on the device.
const PLAN_DAYS_AHEAD = 28;

/**
 * Everything the offline copy needs: all non-archived recipes with their
 * current version, the plan from today on and what the grocery list is built from.
 */
export const GET: RequestHandler = async () => {
	const from = earliestToday();
	return json({
		chapters: await listChapters(),
		recipes: await listCurrentRecipes(),
		plan: await listPlan(from, addDays(from, PLAN_DAYS_AHEAD)),
		grocery: await groceryData(from)
	} satisfies OfflineSync);
};
