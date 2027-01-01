import { describe, expect, it } from 'vitest';
import { checkExport, ExportFile } from './backup';

function file(): ExportFile {
	const at = '2026-01-01T00:00:00.000Z';
	const version = (id: string, recipe_id: string, version_number: number) => ({
		id,
		recipe_id,
		version_number,
		title: 'Soup',
		servings: 2,
		yield_g: null,
		ingredients: [{ id: 'i1', qty: 1, unit: 'piece', name: 'onion', grams: 150, grams_estimated: true, food_id: 'f1' }],
		steps: [{ id: 's1', text: 'Cook.' }],
		notes: null,
		source_url: null,
		change_note: null,
		created_at: at
	});
	return {
		format: 'recipe-box-export',
		version: 2,
		exported_at: at,
		recipes: [
			{ id: 'r1', current_version_id: 'v2', tags: ['soup'], photo_path: null, archived: false, created_at: at, updated_at: at },
			{ id: 'r2', current_version_id: 'v3', tags: [], photo_path: 'abc', archived: true, created_at: at, updated_at: at }
		],
		versions: [version('v1', 'r1', 1), version('v2', 'r1', 2), version('v3', 'r2', 1)],
		foods: [
			{ id: 'f1', name: 'Onions, raw', source: 'usda', source_id: '170000', nutrients: { kcal: 40, protein_g: 1.1, fat_g: 0.1, carbs_g: 9.3 }, created_at: at },
			{ id: 'f2', name: 'Label', source: 'manual', source_id: null, nutrients: { kcal: 1, protein_g: 0, fat_g: 0, carbs_g: 0 }, created_at: at },
			{ id: 'f3', name: 'Label 2', source: 'manual', source_id: null, nutrients: { kcal: 1, protein_g: 0, fat_g: 0, carbs_g: 0 }, created_at: at }
		],
		plan: [
			{ id: 'p1', date: '2026-01-05', recipe_id: 'r1', servings: 4, position: 0, shopped: false, created_at: at },
			{ id: 'p2', date: '2026-01-05', recipe_id: 'r2', servings: null, position: 1, shopped: true, created_at: at }
		],
		grocery_manual: [{ id: 'm1', name: 'Bin bags', created_at: at }],
		staples: [{ key: 'salt', name: 'Salt', needed: false, created_at: at }],
		grocery_terms: [{ name_key: 'onions', canonical: 'onion', aisle: 'produce', source: 'llm', created_at: at }]
	};
}

describe('ExportFile', () => {
	it('accepts a well-formed backup', () => {
		expect(ExportFile.safeParse(file()).success).toBe(true);
		expect(ExportFile.safeParse(JSON.parse(JSON.stringify(file()))).success).toBe(true);
	});
	it('checks batch links, dates and capacity even when meals precede the batch in the file', () => {
		const data = ExportFile.parse(file());
		const cook = { ...data.plan[0]!, is_batch: true };
		const lunch = { ...cook, id: 'lunch', is_batch: false, batch_id: cook.id, servings: 1 };
		data.plan = [lunch, cook];
		expect(checkExport(data)).toEqual([]);
		for (const change of [{ servings: 5 }, { date: '2026-01-04' }, { recipe_id: 'r2' }, { batch_id: 'missing' }]) {
			data.plan = [{ ...lunch, ...change }, cook];
			expect(checkExport(data)).toHaveLength(1);
		}
	});
	it('rejects other files and broken rows', () => {
		expect(ExportFile.safeParse({}).success).toBe(false);
		expect(ExportFile.safeParse({ ...file(), format: 'something-else' }).success).toBe(false);
		expect(ExportFile.safeParse({ ...file(), version: 5 }).success).toBe(false);
		const badDay = file();
		badDay.plan[0]!.date = '2026-02-30';
		expect(ExportFile.safeParse(badDay).success).toBe(false);
		const bad = file();
		(bad.versions[0]!.ingredients[0] as { name: unknown }).name = 5;
		expect(ExportFile.safeParse(bad).success).toBe(false);
	});
});

describe('ExportFile version 1', () => {
	it('is still read, with an empty plan', () => {
		const { plan: _p, grocery_manual: _m, staples: _s, grocery_terms: _t, ...v1 } = { ...file(), version: 1 };
		const parsed = ExportFile.parse(v1);
		expect(parsed.plan).toEqual([]);
		expect(parsed.grocery_manual).toEqual([]);
		expect(parsed.staples).toEqual([]);
		expect(parsed.grocery_terms).toEqual([]);
		expect(parsed.recipes).toHaveLength(2);
	});
});

describe('checkExport', () => {
	it('finds nothing wrong with a consistent backup', () => {
		expect(checkExport(file())).toEqual([]);
		expect(checkExport({ ...file(), recipes: [], versions: [], foods: [], plan: [], grocery_manual: [], staples: [], grocery_terms: [] })).toEqual([]);
	});
	it('reports a recipe whose current version is missing or belongs to another recipe', () => {
		const missing = file();
		missing.recipes[0]!.current_version_id = 'nope';
		expect(checkExport(missing)).toEqual(['Recipe r1 points at a current version that is not in the file']);
		const wrong = file();
		wrong.recipes[0]!.current_version_id = 'v3';
		expect(checkExport(wrong)).toEqual(['Recipe r1 points at a version of another recipe']);
	});
	it('reports versions without their recipe', () => {
		const f = file();
		f.recipes.pop();
		expect(checkExport(f)).toEqual(['Version v3 belongs to a recipe that is not in the file', 'Plan entry p2 is for a recipe that is not in the file']);
	});
	it('reports duplicate plan entries, grocery items, staples and shopping names', () => {
		const f = file();
		f.plan.push({ ...f.plan[0]! });
		f.grocery_manual.push({ ...f.grocery_manual[0]! });
		f.staples.push({ ...f.staples[0]! });
		f.grocery_terms.push({ ...f.grocery_terms[0]! });
		expect(checkExport(f)).toEqual([
			'Duplicate plan entry id: p1',
			'Duplicate grocery item id: m1',
			'Duplicate staple: salt',
			'Duplicate shopping name: onions'
		]);
	});
	it('reports duplicate ids, version numbers and food sources', () => {
		const f = file();
		f.versions[1]!.version_number = 1;
		f.foods.push({ ...f.foods[0]!, id: 'f9' });
		f.recipes.push({ ...f.recipes[1]! });
		expect(checkExport(f)).toEqual(['Duplicate recipe id: r2', 'Duplicate version number: r1 v1', 'Duplicate food source id: usda 170000']);
	});
});

it('round trips personal data and checks manual and smart chapter membership', () => {
	const data = file();
	data.version = 3;
	Object.assign(data.recipes[0]!, { rating: 4, cookingNotes: 'Use less salt', totalMinutes: 27, autoSauce: false });
	data.chapters = [
		{ id: 'a', name: 'Meze', position: 0, pinned: true, members: ['r1'], rules: null },
		{ id: 'b', name: 'Quick', position: 1, pinned: false, members: [], rules: { minutes: 30, tags: ['lunch'] } }
	];
	const copy = ExportFile.parse(JSON.parse(JSON.stringify(data)));
	expect(copy).toEqual(data);
	expect(checkExport(copy)).toEqual([]);
	copy.chapters![0]!.members.push('unknown');
	copy.chapters![1]!.members.push('r1');
	expect(checkExport(copy)).toEqual(['Missing chapter recipe unknown', 'Smart chapters cannot contain manual members']);
});
