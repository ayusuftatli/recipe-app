import { describe, expect, it } from 'vitest';
import { browseHref, chips, filtered, matchesRules, readSelection, type Chapter, type Selection } from './filters';
import { FilterSession } from './filter-session.svelte';
import { cardData } from './tags';
import { importHints } from './import';
import { PatchRecipeRequest, RecipeDraft } from './schema';
import { render } from 'svelte/server';
import RecipeCard from './components/RecipeCard.svelte';

const perServing = { kcal: 550, protein_g: 30, fat_g: 12, carbs_g: 60, fiber_g: 5 };
const dinner = { id: 'a', tags: ['turkish', 'chicken', 'dinner', 'meal prep'], totalMinutes: 25, rating: 4, perServing };
const greek = { ...dinner, id: 'b', tags: ['greek', 'beef', 'dinner'], rating: 2 };
const rows = [dinner, greek];
const rules = { tags: ['dinner', 'turkish', 'greek', 'chicken', 'beef'], kcal: {max: 550}, protein_g: {min: 30} };

it('allows alternatives within a category and requires every category and numerical limit', () => {
	expect(filtered(rows, rules, [])).toEqual(rows);
	for (const tag of ['turkish', 'dinner', 'chicken']) {
		expect(matchesRules({ ...dinner, tags: dinner.tags.filter(t => t !== tag) }, rules)).toBe(false);
	}
	expect(matchesRules({ ...dinner, perServing: { ...perServing, kcal: 551 } }, rules)).toBe(false);
	expect(matchesRules({ ...dinner, perServing: { ...perServing, protein_g: 29.99 } }, rules)).toBe(false);
});

it('requires every personal tag, dietary choice and status independently', () => {
	const tags = ['meal prep', 'freezes well', 'vegetarian', 'needs servings'];
	expect(matchesRules({ tags }, { tags })).toBe(true);
	for (const tag of tags) expect(matchesRules({ tags: tags.filter(t => t !== tag) }, { tags })).toBe(false);
});

it('distinguishes zero from missing data and keeps partial values usable', () => {
	expect(matchesRules({ ...dinner, perServing: null }, { kcal: {max: 600} })).toBe(false);
	expect(matchesRules({ ...dinner, perServing: {...perServing, fiber_g: undefined} }, {fiber_g:{min:0}})).toBe(false);
	expect(matchesRules({ ...dinner, partialCalories: true }, { ...rules, carbs_g: {min:60, max:60}, fat_g:{max:12}, fiber_g:{min:5} })).toBe(true);
	expect(matchesRules(dinner, {fat_g:{max:0}})).toBe(false);
});

it('uses exact time first, and only trusts a known legacy upper bound', () => {
	expect(matchesRules(dinner, { minutes: 25 })).toBe(true);
	expect(matchesRules({ ...dinner, tags: ['under 15 min'] }, { minutes: 15 })).toBe(false);
	expect(matchesRules({ tags: ['under 30 min'] }, { minutes: 30 })).toBe(true);
	expect(matchesRules({ tags: ['under 30 min'] }, { minutes: 20 })).toBe(false);
	expect(matchesRules({ tags: [] }, { minutes: 90 })).toBe(false);
});

it('round trips selections without changing legacy AND, sauce handling or literal search', () => {
	const old = readSelection(new URLSearchParams('tag=turkish&tag=greek'));
	expect(filtered(rows, old, [])).toEqual([]);
	expect(matchesRules({tags:['sauce','dinner']}, {legacy:['dinner']})).toBe(false);
	const url = new URL(browseHref('A & B', {...rules, chapter:'abc'}, 'b'), 'https://test.local');
	expect(url.searchParams.get('q')).toBe('A & B');
	expect(readSelection(url.searchParams)).toMatchObject({...rules, chapter:'abc'});
	expect(browseHref('A & B', {})).toBe('/?q=A+%26+B');
});

it('intersects manual membership and smart rules with additional planner filters', () => {
	const manual: Chapter = { id:'1', name:'Meze', pinned:true, position:0, rules:null, members:['b'] };
	const smart: Chapter = { ...manual, id:'2', members:[], rules:{ stars:4 } };
	const chapters = [manual, smart];
	expect(filtered(rows, { chapter:'1' }, chapters)).toEqual([greek]);
	expect(filtered(rows, { chapter:'2', kcal:{max:600} }, chapters)).toEqual([dinner]);
	expect(filtered(rows, { chapter:'2', kcal:{max:500} }, chapters)).toEqual([]);
	expect(filtered([{...greek, rating:5}], {chapter:'2'}, chapters)).toHaveLength(1);
	expect(filtered(rows, { chapter:'deleted' }, chapters)).toEqual([]);
});

describe('filter panel interaction', () => {
	it('desktop commits immediately, keeps the panel open and removes one bound at a time', () => {
		let value: Selection = {kcal:{min:100,max:550}};
		const panel = new FilterSession(() => value, next => value = next);
		panel.show(true);
		panel.toggle('greek');
		expect(filtered(rows, value, [])).toEqual([greek]);
		panel.toggle('turkish');
		expect(filtered(rows, value, [])).toEqual(rows);
		panel.update(chips(value, []).find(c => c.label === '≥ 100 kcal')!.remove);
		expect(value.kcal).toEqual({max:550});
		expect(panel.open).toBe(true);
	});
	it('mobile previews multiple changes, discards them on cancel and commits on Show', () => {
		let value: Selection = {tags:['greek']};
		const sheet = new FilterSession(() => value, next => value = next);
		sheet.show(false);
		sheet.toggle('turkish');
		sheet.toggle('meal prep');
		expect(filtered(rows, sheet.current, [])).toEqual([dinner]);
		expect(filtered(rows, value, [])).toEqual([greek]);
		sheet.close();
		expect(sheet.current.tags).toEqual(['greek']);
		sheet.show(false);
		sheet.update({});
		sheet.close(true);
		expect(value).toEqual({});
	});
});

it('renders facts, partial warning and rating without category clutter', () => {
	const {body} = render(RecipeCard, {props:{href:'/', title:'Test', recipe:{...dinner,partialCalories:true}}});
	expect(body).toContain('25 min · 550 kcal · 30 g protein');
	expect(body).toContain('(partial)');
	expect(body).toContain('★★★★☆');
	expect(body).not.toContain('turkish');
});

it('preserves import time, respects sauce corrections and keeps private fields out of drafts', () => {
	const draft = {title:'Lime sauce', servings:null, yield_g:null, ingredients:[], steps:[]};
	expect(importHints(draft, {reply:'', draft, total_minutes:42}).totalMinutes).toBe(42);
	expect(cardData(draft, [], {}, false).tags).toEqual(['needs servings']);
	expect(RecipeDraft.parse({...draft, cookingNotes:'private', rating:5})).toEqual(draft);
	expect(PatchRecipeRequest.safeParse({rating:6}).success).toBe(false);
	expect(PatchRecipeRequest.parse({rating:null})).toEqual({rating:null});
});
