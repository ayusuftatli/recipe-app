import { htmlToText } from '@recipe-box/shared';
import { parseServings } from '$lib/editor';
import type { Step } from '$lib/schema';

function record(value: unknown): value is Record<string, unknown> {
	return !!value && typeof value === 'object' && !Array.isArray(value);
}

function clean(value: unknown): string {
	return typeof value === 'string' ? htmlToText(value).trim() : '';
}

/** A complete traversal or none. Never silently lose an unsupported instruction. */
function instructions(value: unknown): Step[] | null {
	const steps: Step[] = [];
	function visit(node: unknown, group?: string, depth = 0): boolean {
		if (depth > 12) return false;
		if (Array.isArray(node)) return node.length > 0 && node.every(item => visit(item, group, depth + 1));
		if (record(node) && 'itemListElement' in node) {
			const heading = [group, clean(node.name)].filter(Boolean).join(' / ');
			return visit(node.itemListElement, heading || undefined, depth + 1);
		}
		const text = clean(record(node) ? node.text : node);
		if (!text) return false;
		for (const line of text.split('\n')) {
			steps.push({ id: String(steps.length + 1), text: line, ...(group && { group }) });
		}
		return true;
	}
	return visit(value) ? steps : null;
}

function servings(value: unknown): number | undefined {
	const values = Array.isArray(value) ? value : [value];
	const labelled = new Set<number>();
	const bare = new Set<number>();
	let hasUnits = false;
	for (const entry of values) {
		const text = typeof entry === 'number' ? String(entry) : clean(entry);
		if (!text) continue;
		const count = text.replace(/^(?:serves|servings?|portions?|portionen|für)\s*:?\s*/i, '')
			.replace(/\s*(?:servings?|portions?|portionen|people|personen|kişilik)$/i, '');
		if (!/^\d+(?:[.,]\d+)?(?:\s*(?:[-–—]|to|bis)\s*\d+(?:[.,]\d+)?)?$/i.test(count)) {
			hasUnits = true;
			continue;
		}
		const n = parseServings(count);
		if (n && Number.isFinite(n)) (text === count ? bare : labelled).add(n);
	}
	// Some sites pair "12" with "12 muffins". Pieces are not portions.
	if (labelled.size) return labelled.size === 1 ? [...labelled][0] : undefined;
	return !hasUnits && bare.size === 1 ? [...bare][0] : undefined;
}

function minutes(value: unknown): number | undefined {
	if (typeof value !== 'string') return;
	const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i.exec(value.trim());
	if (!match || !/\d/.test(value) || /T$/i.test(value.trim())) return;
	const [, days, hours, mins, seconds] = match;
	const total = Number(days ?? 0) * 1440 + Number(hours ?? 0) * 60 + Number(mins ?? 0) + Number(seconds ?? 0) / 60;
	return Number.isFinite(total) ? total : undefined;
}

/** Only take the reduced assistant path when we can construct every core field. */
export function structuredRecipe(content: string) {
	let data: unknown;
	try {
		data = JSON.parse(content);
	} catch {
		return null;
	}
	if (!record(data) || ![data['@type']].flat().includes('Recipe')) return null;
	const title = clean(data.name);
	const steps = instructions(data.recipeInstructions);
	if (!title || !steps || !Array.isArray(data.recipeIngredient)) return null;
	const ingredients = data.recipeIngredient.map(clean);
	if (!ingredients.length || ingredients.some(line => !line)) return null;

	const prep = minutes(data.prepTime);
	const cook = minutes(data.cookTime);
	// An explicit but unfamiliar total may include resting time beyond prep and cooking.
	const total = data.totalTime != null && data.totalTime !== ''
		? minutes(data.totalTime)
		: prep !== undefined && cook !== undefined ? prep + cook : undefined;
	const totalMinutes = total && Number.isFinite(total) ? Math.ceil(total) : undefined;
	const portions = servings(data.recipeYield);
	return {
		title, steps, servings: portions, totalMinutes,
		context: {
			title, ingredients, servings: portions,
			yield: data.recipeYield, cuisine: data.recipeCuisine, category: data.recipeCategory, method: data.cookingMethod,
			// Timing and method may need interpretation if the site omits a usable duration.
			...(!totalMinutes && {
				totalTime: data.totalTime, prepTime: data.prepTime, cookTime: data.cookTime,
				instructions: steps.map(step => step.text)
			})
		}
	};
}
