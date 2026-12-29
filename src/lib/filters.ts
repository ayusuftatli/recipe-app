import { z } from 'zod';
import { CATEGORY_GROUPS, CATEGORIES, TIME_TAGS } from './categories';
import { matchesTags, selectedTags } from './collection';
import { isCalculatedTag } from './tags';
import type { CardData } from './types';

export const nutrients = ['kcal', 'protein_g', 'carbs_g', 'fat_g', 'fiber_g'] as const;
const bound = z.number().finite().nonnegative().optional();
const range = z.object({ min: bound, max: bound }).strict();
export const RuleSchema = z.object({
	legacy: z.array(z.string()).optional(),
	tags: z.array(z.string()).optional(),
	minutes: bound,
	stars: z.number().int().min(1).max(5).optional(),
	kcal: range.optional(), protein_g: range.optional(), carbs_g: range.optional(),
	fat_g: range.optional(), fiber_g: range.optional()
}).strict();
export type Rules = z.infer<typeof RuleSchema>;
export type Selection = Rules & { chapter?: string };
export const ChapterSchema = z.object({
	id: z.string().min(1), name: z.string().trim().min(1).max(80),
	pinned: z.boolean(), position: z.number().int(),
	rules: RuleSchema.nullable(), members: z.array(z.string())
});
export type Chapter = z.infer<typeof ChapterSchema>;

export function personal(t: string) {
	return !CATEGORIES.includes(t) && !TIME_TAGS.includes(t) && !isCalculatedTag(t);
}

export function readSelection(params: URLSearchParams): Selection {
	let rules: Rules = {};
	try {
		rules = RuleSchema.parse(JSON.parse(params.get('filters') ?? '{}'));
	} catch { /* Ignore malformed optional parameters. */ }
	return { ...rules, legacy: selectedTags(params), chapter: params.get('chapter') || undefined };
}

export function filterParams({ chapter, legacy, ...rules }: Selection) {
	const params = new URLSearchParams();
	for (const tag of legacy ?? []) params.append('tag', tag);
	if (chapter) params.set('chapter', chapter);
	const serialized = JSON.stringify(rules);
	if (serialized !== '{}') params.set('filters', serialized);
	return params;
}

export function matchesRules(r: CardData, rules: Rules) {
	if (rules.legacy?.length && !matchesTags(r.tags, rules.legacy)) return false;
	const chosen = rules.tags ?? [];
	for (const [name, values] of Object.entries(CATEGORY_GROUPS)) {
		if (name === 'Dietary') continue;
		const group = chosen.filter(t => values.includes(t));
		if (group.length && !group.some(t => r.tags.includes(t))) return false;
	}
	if (chosen.some(t => (!CATEGORIES.includes(t) || CATEGORY_GROUPS.Dietary.includes(t)) && !r.tags.includes(t))) return false;
	if (rules.stars && (r.rating ?? 0) < rules.stars) return false;
	if (rules.minutes !== undefined) {
		// A legacy category only qualifies when its upper bound guarantees a match.
		const time = r.totalMinutes ?? (r.tags.includes('under 15 min') ? 15 : r.tags.includes('under 30 min') ? 30 : Infinity);
		if (time > rules.minutes) return false;
	}
	for (const key of nutrients) {
		const limits = rules[key];
		if (!limits) continue;
		const n = r.perServing?.[key];
		if (n === undefined || n < (limits.min ?? 0) || n > (limits.max ?? Infinity)) return false;
	}
	return true;
}

export function filtered<T extends CardData & { id: string }>(rows: T[], selection: Selection, chapters: Chapter[], hideSauces = false) {
	const chapter = chapters.find(c => c.id === selection.chapter);
	const ids = chapter && !chapter.rules ? new Set(chapter.members) : null;
	return rows.filter(r => {
		if (selection.chapter && (!chapter || !(ids ? ids.has(r.id) : matchesRules(r, chapter.rules!)))) return false;
		if (hideSauces && !chapter && !selection.tags?.includes('sauce') && r.tags.includes('sauce')) return false;
		return matchesRules(r, selection);
	});
}

export function browseHref(q: string, selection: Selection, id?: string) {
	const params = filterParams(selection);
	if (id) params.set('view', 'browse');
	if (q) params.set('q', q);
	return (id ? '/recipes/' + id : '/') + (params.size ? '?' + params : '');
}

export function chips(s: Selection, chapters: Chapter[]) {
	const items: { label: string; remove: Selection }[] = [];
	if (s.chapter) items.push({ label: chapters.find(c => c.id === s.chapter)?.name ?? 'Missing chapter', remove: { ...s, chapter: undefined } });
	for (const field of ['legacy', 'tags'] as const) {
		for (const t of s[field] ?? []) {
			const rest = s[field]?.filter(v => v !== t);
			items.push({ label: t, remove: { ...s, [field]: rest?.length ? rest : undefined } });
		}
	}
	if (s.minutes !== undefined) items.push({ label: '≤ ' + s.minutes + ' min', remove: { ...s, minutes: undefined } });
	if (s.stars) items.push({ label: s.stars + '★ & up', remove: { ...s, stars: undefined } });
	for (const key of nutrients) {
		for (const side of ['min', 'max'] as const) {
			const value = s[key]?.[side];
			if (value === undefined) continue;
			const rest = { ...s[key] };
			delete rest[side];
			const unit = key === 'kcal' ? ' kcal' : ' g ' + (key === 'fiber_g' ? 'fibre' : key.split('_')[0]);
			items.push({ label: (side === 'min' ? '≥ ' : '≤ ') + value + unit, remove: { ...s, [key]: Object.keys(rest).length ? rest : undefined } });
		}
	}
	return items;
}
