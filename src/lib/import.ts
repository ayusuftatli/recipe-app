import { CATEGORY_GROUPS, CATEGORIES, TIME_TAGS } from './categories';
import { exactGrams, parseServings } from './editor';
import type { AssistantReply, RecipeDraft } from './schema';
import { sauceTitle } from './tags';
import type { ImportHints } from './types';
import { uuid } from './uuid';

export { MAX_SOURCE_CHARS, extractJsonLdRecipe, extractImageUrl, htmlToText } from '@recipe-box/shared';

/** Only offer an estimate for a meal still missing servings after source parsing. */
export function importHints(draft: RecipeDraft, reply: AssistantReply): ImportHints {
	const detected = sauceTitle(draft.title);
	const labels = (reply.categories ?? []).map(t => t.trim().toLowerCase().replace(/[-_ ]+/g, ' '));
	const sauce = detected || (reply.is_sauce ?? labels.includes('sauce'));
	const tags = new Set<string>();
	if (sauce && !detected) tags.add('sauce');
	for (const label of labels) {
		const tag = CATEGORIES.find(t => t.replaceAll('-', ' ') === label);
		if (!tag || tag === 'sauce' || (sauce && CATEGORY_GROUPS.Meal.includes(tag))) continue;
		if (tags.size < 12) tags.add(tag);
	}
	if (reply.total_minutes && reply.total_minutes < 30) {
		if (reply.total_minutes < 15) tags.add(TIME_TAGS[0]!);
		tags.add(TIME_TAGS[1]!);
	}
	return {
		totalMinutes: reply.total_minutes ?? undefined,
		tags: [...tags],
		suggestedServings: !sauce && draft.servings === null ? reply.suggested_servings ?? null : null
	};
}

/** Only recognise explicitly labelled portions, never ingredient amounts or cooking times. */
export function minimumStatedServings(content: string, kind: 'text' | 'json-ld' = 'text'): number | undefined {
	if (kind === 'json-ld') {
		try {
			const yieldValue = JSON.parse(content)?.recipeYield;
			const yields = Array.isArray(yieldValue) ? yieldValue : [yieldValue];
			for (const text of yields) {
				if (typeof text !== 'string') continue;
				// A bare range is common in recipeYield. Leave single counts to the assistant
				// because a yield in pieces (e.g. 12 muffins) can differ from servings.
				const servings = minimumStatedServings(text)
					?? (/^\s*\d+\s*(?:[-–—]|to|bis)\s*\d+\s*$/i.test(text) ? parseServings(text) : undefined);
				if (servings && Number.isFinite(servings)) return servings;
			}
			return undefined;
		} catch {
			// A long JSON-LD source can be truncated. Keep the assistant’s result.
			return undefined;
		}
	}
	const match = /\b(?:serves|servings?|portions?|portionen|für)\s*:?\s*(\d+\s*(?:[-–—]|to|bis)\s*\d+)\b/i.exec(content)
		?? /\b(\d+\s*(?:[-–—]|to|bis)\s*\d+)\s*(?:servings?|portions?|portionen|people|personen|kişilik)\b/i.exec(content);
	const value = match && parseServings(match[1]!);
	return value && Number.isFinite(value) ? value : undefined;
}

/** Parses model output that should be JSON, tolerating ```json fences or stray prose around it. */
export function parseModelJson(text: string): unknown {
	const trimmed = text.trim();
	try {
		return JSON.parse(trimmed);
	} catch {
		const start = trimmed.indexOf('{');
		const end = trimmed.lastIndexOf('}');
		if (start === -1 || end <= start) throw new Error('No JSON object found in the model output');
		return JSON.parse(trimmed.slice(start, end + 1));
	}
}

/**
 * Makes LLM output safe to store:
 * - ids: kept only when they match an item of the previous draft (so the
 *   version diff can match them); everything else gets a fresh uuid
 * - food_id always taken from the previous draft's item, never from the model
 * - mass units (g/kg/mg) get exact grams, never an estimate
 */
export function finalizeDraft(draft: RecipeDraft, previous: RecipeDraft | null = null): RecipeDraft {
	const prevIngredients = new Map((previous?.ingredients ?? []).map((i) => [i.id, i]));
	const prevSteps = new Set((previous?.steps ?? []).map((s) => s.id));
	const used = new Set<string>();

	const keepId = (id: string, known: boolean) => {
		if (known && !used.has(id)) {
			used.add(id);
			return id;
		}
		return uuid();
	};

	return {
		...draft,
		ingredients: draft.ingredients.map((ing) => {
			const prev = prevIngredients.get(ing.id);
			const id = keepId(ing.id, prev !== undefined);
			const exact = exactGrams(ing.qty, ing.unit ?? '');
			const grams = exact ?? ing.grams;
			const food_id = id === prev?.id ? prev.food_id : undefined;
			const out = { ...ing, id, grams, grams_estimated: exact !== null || grams === null ? false : ing.grams_estimated };
			if (food_id !== undefined) out.food_id = food_id;
			else delete out.food_id;
			return out;
		}),
		steps: draft.steps.map((s) => ({ ...s, id: keepId(s.id, prevSteps.has(s.id)) }))
	};
}

/** One-line description for the chat, e.g. "Shakshuka: 8 ingredients, 5 steps (3 weights estimated)". */
export function describeDraft(d: RecipeDraft): string {
	const estimated = d.ingredients.filter((i) => i.grams_estimated).length;
	const missing = d.ingredients.filter((i) => i.grams === null).length;
	const flags = [estimated && `${estimated} weight${estimated === 1 ? '' : 's'} estimated`, missing && `${missing} without weight`].filter(Boolean);
	const counts = `${d.ingredients.length} ingredient${d.ingredients.length === 1 ? '' : 's'}, ${d.steps.length} step${d.steps.length === 1 ? '' : 's'}`;
	return `${d.title}: ${counts}${flags.length ? ` (${flags.join(', ')})` : ''}`;
}

/** True when the whole message is a single http(s) URL. */
export function asUrl(message: string): URL | null {
	const s = message.trim();
	if (!/^https?:\/\/\S+$/i.test(s)) return null;
	try {
		return new URL(s);
	} catch {
		return null;
	}
}
