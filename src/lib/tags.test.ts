import { describe, expect, it } from 'vitest';
import { recipeTags, sauceTitle, tagCaption, tagsOf, type TagSource } from './tags';

const food = { kcal: 400, protein_g: 0, carbs_g: 35, fat_g: 0 };
const ingredient = { id: 'a', qty: 200, unit: 'g', name: 'flour', grams: 200, grams_estimated: false, food_id: 'a' };
const meal: TagSource = { title: 'Pancakes', servings: 2, yield_g: 500, ingredients: [ingredient] };

describe('calorie tags', () => {
	it.each([
		[0, '≤400'], [400, '≤400'], [400.49, '≤400'], [400.5, '401–599'],
		[599, '401–599'], [599.5, '600+'], [600, '600+']
	])('uses rounded kcal per serving at %s', (kcal, expected) => {
		const result = recipeTags(meal, ['breakfast'], { a: { ...food, kcal } });
		expect(result).toEqual({ tags: [expected + ' kcal/serving', 'breakfast'], partialCalories: false });
	});

	it('never substitutes the batch or per-100 g value for missing servings', () => {
		expect(recipeTags({ ...meal, servings: null }, [], { a: food }).tags).toEqual(['needs servings']);
		expect(recipeTags(meal, [], {}).tags).toEqual([]);
	});

	it('marks partial counts without splitting the filter, ignoring optional ingredients', () => {
		const other = { ...ingredient, id: 'b', grams: null };
		const recipe = { ...meal, ingredients: [ingredient, other] };
		const result = recipeTags(recipe, [], { a: food });
		expect(result.tags).toEqual(['≤400 kcal/serving']);
		expect(tagCaption(result.tags, result.partialCalories)).toBe('≤400 kcal/serving (partial)');
		expect(recipeTags({ ...meal, ingredients: [ingredient, { ...other, optional: true }] }, [], { a: food }).partialCalories).toBe(false);
	});

	it('replaces stale calculated tags, keeps custom tags and orders available filters by calories', () => {
		const low = recipeTags(meal, ['needs servings', 'breakfast'], { a: food });
		const high = recipeTags({ ...meal, servings: 1 }, low.tags, { a: food });
		expect(high.tags).toEqual(['600+ kcal/serving', 'breakfast']);
		expect(tagsOf([high, low])).toEqual(['≤400 kcal/serving', '600+ kcal/serving', 'breakfast']);
	});
});

describe('sauces', () => {
	it.each(['Pasta sauce', 'Tomatensoße', 'Sarımsak Sosu', 'Béchamel', 'Chimichurri', 'Basil pesto', 'Salsa verde'])(
		'recognises %s without requiring servings', (title) => {
			expect(recipeTags({ ...meal, title, servings: null }, [], {}).tags).toEqual(['sauce']);
		}
	);

	it.each(['Chicken with hot sauce', 'Pasta mit Tomatensauce', 'Soslu tavuk', 'Spaghetti marinara', 'Pasta al pesto', 'Soy sauce noodles'])(
		'skips a whole dish like %s', (title) => expect(sauceTitle(title)).toBe(false)
	);

	it('ignores sauce sections, deduplicates manual tags and allows portioned sauces', () => {
		const ingredients = [{ ...ingredient, group: 'Sauce', name: 'soy sauce' }];
		expect(recipeTags({ ...meal, ingredients }, [], {}).tags).toEqual([]);
		expect(recipeTags({ ...meal, title: 'Hot sauce' }, ['sauce'], { a: food }).tags).toEqual(['≤400 kcal/serving', 'sauce']);
		expect(recipeTags({ ...meal, servings: null }, ['sauce'], {}).tags).toEqual(['sauce']);
	});
});

it('calculates nutrition tags from serving macros and withholds low carb for incomplete counts', () => {
	const a = { ...food, protein_g: 25, carbs_g: 20 };
	expect(recipeTags(meal, [], { a }).tags).toEqual(['≤400 kcal/serving', 'high protein', 'low carb']);
	const partial = { ...meal, ingredients: [ingredient, { ...ingredient, id: 'b', grams: null }] };
	expect(recipeTags(partial, [], { a }).tags).toEqual(['≤400 kcal/serving', 'high protein']);
	expect(recipeTags(meal, ['low carb'], { a: { ...a, carbs_g: 21, protein_g: 24 } }).tags).toEqual(['≤400 kcal/serving']);
});
