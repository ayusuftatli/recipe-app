import { describe, expect, it, vi } from 'vitest';
import { finalizeDraft, importHints } from '$lib/import';
import { runAssistant } from './llm';
import { structuredRecipe } from './structured-recipe';

vi.mock('$env/dynamic/private', () => ({ env: {} }));

const soup = {
	'@type': 'Recipe', name: 'Italian vegetable soup',
	recipeYield: 8, totalTime: 'PT1H10M', prepTime: 'PT15M', cookTime: 'PT55M',
	recipeIngredient: ['140g small pasta shapes', '1 tbsp olive oil'],
	recipeInstructions: [
		{ '@type': 'HowToStep', text: 'Warm the oil.' },
		{ '@type': 'HowToStep', text: 'Add pasta and simmer for 6–8 mins.' }
	],
	recipeCuisine: 'Italian', recipeCategory: 'Dinner, Soup',
	nutrition: { calories: '215 calories' }
};
const url = 'https://example.org/soup';
function input(data: unknown) {
	return { message: url, source: { url, kind: 'json-ld' as const, content: JSON.stringify(data) } };
}
const enriched = {
	ingredients: [
		{ name: 'pasta', qty: 140, unit: 'g', grams: 120, grams_estimated: true },
		{ name: 'olive oil', qty: 1, unit: 'tbsp', grams: 13.5, grams_estimated: true }
	],
	yield_g: null, servings: 3, total_minutes: 50, categories: ['italian', 'soup'],
	title: 'Wrong title', steps: [{ text: 'Wrong method' }]
};

describe('structured imports', () => {
	it('uses the source over conflicting model fields and excludes unnecessary text', async () => {
		const result = await runAssistant(input(soup), async messages => {
			const context = JSON.parse(String(messages[1]?.content));
			expect(context).toMatchObject({ title: soup.name, ingredients: soup.recipeIngredient, cuisine: 'Italian' });
			expect(context.instructions).toEqual(soup.recipeInstructions.map(s => s.text));
			expect(context).not.toHaveProperty('nutrition');
			return JSON.stringify(enriched);
		});
		if (!result.ok || !result.reply.draft) throw Error('Expected a draft');
		const draft = finalizeDraft(result.reply.draft);
		expect(draft.title).toBe(soup.name);
		expect(draft.servings).toBe(8);
		expect(draft.steps.map(s => s.text)).toEqual(soup.recipeInstructions.map(s => s.text));
		expect(draft.ingredients).toMatchObject([{ grams: 140, grams_estimated: false }, { grams: 13.5, grams_estimated: true }]);
		expect(importHints(draft, result.reply)).toMatchObject({ totalMinutes: 70, tags: ['italian', 'soup'] });
	});
	it('keeps section order, decodes markup and combines explicit prep and cooking durations', () => {
		const recipe = structuredRecipe(JSON.stringify({
			...soup, name: 'Salt &amp; pepper', totalTime: undefined, cookTime: 'PT1H',
			recipeInstructions: [
				{ '@type': 'HowToSection', name: 'Sauce', itemListElement: [{ text: '<p>Whisk.</p>' }, 'Season.'] },
				'Serve.'
			]
		}));
		expect(recipe).toMatchObject({ title: 'Salt & pepper', totalMinutes: 75, steps: [
			{ group: 'Sauce', text: 'Whisk.' }, { group: 'Sauce', text: 'Season.' }, { text: 'Serve.' }
		] });
		expect(recipe?.steps[2]?.group).toBeUndefined();
	});
	it.each([
		['Serves 4–6', 4], ['2 to 4 servings', 2], [['12 muffins', '6 servings'], 6],
		[['12', '12 muffins'], undefined], ['1 loaf', undefined], ['2 kg', undefined], ['0', undefined]
	] as const)('handles recipe yield %j', (recipeYield, expected) => {
		expect(structuredRecipe(JSON.stringify({ ...soup, recipeYield }))?.servings).toBe(expected);
	});
	it('asks the assistant for ambiguous timing and yield', async () => {
		const data = { ...soup, recipeYield: 'enough for three', totalTime: '50 minutes' };
		const result = await runAssistant(input(data), async messages => {
			expect(JSON.parse(String(messages[1]?.content))).toMatchObject({
				instructions: soup.recipeInstructions.map(s => s.text), yield: data.recipeYield
			});
			return JSON.stringify(enriched);
		});
		expect(result).toMatchObject({ ok: true, reply: { total_minutes: 50, draft: { servings: 3 } } });
	});
	it('still uses the lower stated portion count on the full assistant path', async () => {
		const result = await runAssistant({ message: 'Soup, serves 4–6' }, async () => JSON.stringify({
			reply: 'Soup', draft: { title: 'Soup', servings: 6, yield_g: null, ingredients: [], steps: [] }
		}));
		expect(result).toMatchObject({ ok: true, reply: { draft: { servings: 4 } } });
	});
	it('retains the full assistant for incomplete data, text, photos and edits', async () => {
		const complete = async () => JSON.stringify({ draft: null, reply: 'Full assistant' });
		for (const request of [
			input({ ...soup, recipeIngredient: [] }),
			input({ ...soup, recipeInstructions: ['Mix.', { url: 'missing text' }] }),
			{ message: url, source: { url, kind: 'json-ld' as const, content: '{"@type":' } },
			{ message: url, source: { url, kind: 'text' as const, content: JSON.stringify(soup) } },
			{ ...input(soup), image: 'data:image/png;base64,abc' },
			{ ...input(soup), current: { title: 'Old', servings: 1, yield_g: null, ingredients: [], steps: [] } }
		]) expect(await runAssistant(request, complete)).toMatchObject({ ok: true, reply: { reply: 'Full assistant' } });
	});
});

it('retries missing filter labels separately without replacing the recipe', async () => {
	const complete = vi.fn()
		.mockResolvedValueOnce(JSON.stringify({ ...enriched, categories: ['high protein'] }))
		.mockResolvedValueOnce(JSON.stringify({ categories: ['lunch', 'soup', 'italian', 'stovetop', 'vegetarian'], is_sauce: false }));
	const result = await runAssistant(input(soup), complete);
	expect(complete).toHaveBeenCalledTimes(2);
	expect(result).toMatchObject({ ok: true, reply: {
		draft: { title: soup.name }, total_minutes: 70,
		categories: ['lunch', 'soup', 'italian', 'stovetop', 'vegetarian']
	} });
});

it('preserves a usable import when the separate tagging request fails', async () => {
	const complete = vi.fn()
		.mockResolvedValueOnce(JSON.stringify({ ...enriched, categories: [] }))
		.mockRejectedValueOnce(new Error('Unavailable'));
	expect(await runAssistant(input(soup), complete)).toMatchObject({
		ok: true, reply: { draft: { title: soup.name }, categories: [] }
	});
});
