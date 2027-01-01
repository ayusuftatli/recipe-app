interface Portion {
	id: string;
	date: string;
	recipe_id: string;
	servings: number | null;
	is_batch?: boolean;
	batch_id?: string | null;
}

export function batchProblem(entries: Portion[]): string | null {
	const batches = new Map<string, { cook: Portion; left: number }>();
	for (const cook of entries) {
		if (!cook.is_batch) continue;
		if (cook.batch_id || !cook.servings || cook.servings <= 0 || cook.servings > 1000)
			return 'Set the batch size between 1 and 1000 servings.';
		batches.set(cook.id, { cook, left: cook.servings });
	}
	for (const meal of entries) {
		if (!meal.batch_id) continue;
		const batch = batches.get(meal.batch_id);
		if (!batch || meal.recipe_id !== batch.cook.recipe_id)
			return 'Remove scheduled portions before removing or changing the batch.';
		if (meal.date < batch.cook.date) return 'Schedule portions on or after the cooking date.';
		if (!meal.servings || meal.servings <= 0) return 'Choose a portion size.';
		batch.left -= meal.servings;
		if (batch.left < -1e-9) return 'There are not enough portions left in this batch.';
	}
	return null;
}
