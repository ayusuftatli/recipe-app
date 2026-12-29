import { computeNutrition } from './nutrition';
import type { Nutrients, RecipeDraft } from './schema';

const LOW = '≤400 kcal/serving';
const MEDIUM = '401–599 kcal/serving';
const HIGH = '600+ kcal/serving';
export const BANDS = [LOW, MEDIUM, HIGH];
export const NUTRITION_TAGS = [...BANDS, 'high protein', 'low carb'];
export const NEEDS_SERVINGS = 'needs servings';

/** A conservative fallback for existing recipes and manual entry. Never look at
 * ingredient names or section headings, which often refer to just one component. */
export function sauceTitle(title: string): boolean {
	const name = title.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/[.!]+$/, '');
	if (/\b(with|in|mit|ile|soslu|al|con|au|avec)\b/.test(name)) return false;
	if (/(?:sauce|soße|sosse|\bsos|\bsosu)(?: (?:for|fur) .+)?$/.test(name)) return true;
	// Named sauces are also common toppings, e.g. "spaghetti marinara".
	if (/\b(pasta|spaghetti|penne|ravioli|gnocchi|linguine|pizzas?|tacos?|chicken|steak|salmon|eggs)\b/.test(name)) return false;
	return /(?:^|[\s-])(?:pesto(?: genovese)?|aioli|chimichurri|bechamel|hollandaise|marinara|gravy|vinaigrette|salsa(?: verde| roja)?)$/.test(name);
}

export type TagSource = Pick<RecipeDraft, 'title' | 'servings' | 'ingredients' | 'yield_g'>;

/** Read-only tags follow the current version, including background food matches. */
export function recipeTags(recipe: TagSource, manual: string[], nutrients: Record<string, Nutrients>, autoSauce = true) {
	const { tags, partialCalories } = cardData(recipe, manual, nutrients, autoSauce);
	return { tags, partialCalories };
}

export function cardData(recipe: TagSource, manual: string[], nutrients: Record<string, Nutrients>, autoSauce = true) {
	const sauce = manual.includes('sauce') || (autoSauce && sauceTitle(recipe.title));
	const tags: string[] = [];
	let partialCalories = false;
	const { perServing, missing } = computeNutrition(recipe, nutrients);
	if (recipe.servings === null) {
		if (!sauce) tags.push(NEEDS_SERVINGS);
	} else {
		if (perServing && Number.isFinite(perServing.kcal)) {
			// Compare the same whole kcal shown in the nutrition panel.
			const kcal = Math.round(perServing.kcal);
			tags.push(kcal <= 400 ? LOW : kcal >= 600 ? HIGH : MEDIUM);
			partialCalories = missing.length > 0;
			// Missing foods can only increase protein, but could invalidate a low carb label.
			if (perServing.protein_g >= 25) tags.push('high protein');
			if (!partialCalories && kcal > 0 && perServing.carbs_g <= 20) tags.push('low carb');
		}
	}
	if (sauce) tags.push('sauce');
	// A tag copied from a summary must never pin an old calorie band.
	for (const tag of manual) {
		if (!isCalculatedTag(tag) && !tags.includes(tag)) tags.push(tag);
	}
	return { tags, partialCalories, perServing };
}

export function isCalculatedTag(tag: string): boolean {
	return NUTRITION_TAGS.includes(tag) || tag === NEEDS_SERVINGS;
}

export function tagLabel(tag: string, partialCalories = false): string {
	return partialCalories && BANDS.includes(tag) ? `${tag} (partial)` : tag;
}

export function tagCaption(tags: string[], partialCalories = false): string {
	return tags.map((tag) => tagLabel(tag, partialCalories)).join(' · ');
}

export function tagsOf(recipes: { tags: string[] }[]): string[] {
	const tags = new Set(recipes.flatMap((r) => r.tags));
	const first = [...NUTRITION_TAGS, 'sauce', NEEDS_SERVINGS].filter((tag) => tags.delete(tag));
	return [...first, ...[...tags].sort()];
}
