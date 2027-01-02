import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import postgres from 'postgres';
import { expect, test, vi } from 'vitest';

const env = vi.hoisted(() => ({ DATABASE_URL: '', DATABASE_PATH: '' }));
vi.mock('$env/dynamic/private', () => ({ env }));

// Opt in with a local PostgreSQL account that can create a disposable database.
test.skipIf(!process.env.TEST_POSTGRES_URL)('SQLite cutover, restart, concurrent versioning and immutable history', async () => {
	const url = new URL(process.env.TEST_POSTGRES_URL!);
	expect(['localhost', '127.0.0.1', '[::1]']).toContain(url.hostname);
	const admin = postgres(url.href, { max: 1 });
	const name = 'recipe_test_' + randomUUID().replaceAll('-', '');
	const dir = mkdtempSync(join(tmpdir(), 'recipe-box-'));
	let created = false;
	try {
		await admin`CREATE DATABASE ${admin(name)}`;
		created = true;
		url.pathname = '/' + name;
		env.DATABASE_URL = url.href;
		env.DATABASE_PATH = join(dir, 'legacy.db');
		const legacy = new DatabaseSync(env.DATABASE_PATH);
		legacy.exec(`
			CREATE TABLE foods (id TEXT);
			CREATE TABLE recipes (id TEXT);
			CREATE TABLE recipe_versions (id TEXT);
			CREATE TABLE plan_entries (id TEXT);
			CREATE TABLE grocery_manual (id TEXT);
			CREATE TABLE grocery_checks (key TEXT, sig TEXT, checked INTEGER, checked_at TEXT);
			INSERT INTO grocery_checks VALUES ('milk', '1', 1, '2026-01-01T00:00:00Z');
			CREATE TABLE pantry_staples (key TEXT);
		`);
		const { db, runMigrations } = await import('./index');
		const { groceryChecks } = await import('./schema');
		const { createRecipe, patchRecipe, listRecipes, saveRecipe, restoreVersion, listVersions, getRecipe, listCurrentRecipes, recipeCollection } = await import('../recipes');
		try {
			// A missing final table must roll back even rows already copied.
			await expect(runMigrations()).rejects.toThrow(/grocery_terms/);
			expect(await db.select().from(groceryChecks)).toHaveLength(0);
			legacy.exec('CREATE TABLE grocery_terms (name_key TEXT)');
			legacy.close();
			await runMigrations();
			expect(await db.select().from(groceryChecks)).toMatchObject([{ key: 'milk', checked: true }]);
			env.DATABASE_PATH = join(dir, 'no-longer-present.db');
			await runMigrations();

			const draft = { title: '100% Lime', servings: 1.5, yield_g: null, ingredients: [], steps: [] };
			const { recipeBySource } = await import('../recipes');
			const source_url = 'https://example.org/lime';
			const id = await createRecipe({ ...draft, source_url }, ['citrus']);
			expect(await recipeBySource(source_url)).toEqual({ id, title: draft.title });
			expect(await listRecipes({ q: '% lime', tag: ['citrus'] })).toMatchObject([{ id }]);
			const saves = await Promise.all(Array.from({ length: 10 }, (_, i) =>
				saveRecipe(id, { ...draft, title: 'Edit ' + i }, [])
			));
			expect(saves.every((s) => s?.created)).toBe(true);
			expect(await recipeBySource(source_url)).toBeUndefined();
			expect(await restoreVersion(id, 1)).toBe(12);
			expect(await listVersions(id)).toHaveLength(12);
			// Automatic tags are projections of the current version, never stored on a recipe.
			const { saveFood } = await import('../foods');
			const food_id = await saveFood({
				name: 'Flour', source: 'manual', source_id: null,
				nutrients: { kcal: 350, fat_g: 1, carbs_g: 70, protein_g: 10 }
			});
			const ingredients = [{ id: 'a', name: 'flour', qty: 200, grams: 200, unit: 'g', grams_estimated: false, food_id }];
			const meal = { ...draft, title: 'Pancakes', ingredients, servings: null };
			const mealId = await createRecipe(meal, ['breakfast']);
			await createRecipe({ ...draft, title: 'Garlic sauce', servings: null }, []);
			expect(await listRecipes({ tag: ['sauce'] })).toMatchObject([{ title: 'Garlic sauce' }]);
			expect(await listRecipes({ tag: ['needs servings'] })).toMatchObject([{ id: mealId }]);
			await saveRecipe(mealId, { ...meal, servings: 2 }, ['breakfast']);
			const filtered = await recipeCollection({ tag: ['≤400 kcal/serving'], q: 'FLOUR' });
			expect(filtered.recipes).toMatchObject([{ id: mealId, tags: ['≤400 kcal/serving', 'breakfast'] }]);
			expect(filtered.tags).toContain('sauce');
			expect((await getRecipe(mealId))?.tags).toEqual(['breakfast']);
			expect((await listCurrentRecipes()).find((r) => r.id === mealId)?.tags).toEqual(filtered.recipes[0]?.tags);
			await patchRecipe(mealId, { rating: 5, cookingNotes: 'Less salt' });
			const unchanged = await saveRecipe(mealId, { ...meal, servings: 2 }, ['breakfast'], undefined, { totalMinutes: 21 });
			expect(unchanged).toEqual({ created: false, version_number: 2 });
			expect((await listCurrentRecipes()).find(r => r.id === mealId)).toMatchObject({
				totalMinutes: 21, rating: 5, cookingNotes: 'Less salt', perServing: { kcal: 350, protein_g: 10 }
			});
			await restoreVersion(mealId, 1);
			expect(await getRecipe(mealId)).toMatchObject({ rating: 5, cookingNotes: 'Less salt', totalMinutes: 21 });
			const { chapters, members } = await import('./schema');
			await db.insert(chapters).values([
				{ id: 'm', name: 'Manual', position: 0 },
				{ id: 's', name: 'Smart', position: 1, pinned: true, rules: { stars: 4 } }
			]);
			await db.insert(members).values({ chapter: 'm', recipe: mealId });
			const { exportAll, importAll } = await import('../backup');
			const { ExportFile } = await import('../../backup');
			const { addPlanEntry, patchPlanEntry, removePlanEntry, listPlan } = await import('../plan');
			const { groceryData } = await import('../grocery');
			const { dailyNutrition } = await import('../../nutrition');
			const vegetables = await Promise.all(['Broccoli', 'Cauliflower', 'Spinach'].map(async name => ({
				...ingredients[0]!, id: name, name, grams: 100, qty: 100,
				food_id: await saveFood({ name, source: 'manual', source_id: null,
					nutrients: { kcal: 30, fat_g: 0, carbs_g: 5, protein_g: 2 } })
			})));
			const recipe_id = await createRecipe({
				...meal, title: 'Broccoli, cauliflower and spinach soup', servings: 2, ingredients: vegetables
			}, []);
			const sunday = '2027-01-03';
			const batch_id = (await addPlanEntry({ date: sunday, recipe_id, servings: 8 }))!;
			expect(dailyNutrition(await listPlan(sunday, sunday)).totals?.kcal).toBe(360);
			const { AddPlanEntryRequest, PatchPlanEntryRequest } = await import('../../schema');
			expect(AddPlanEntryRequest.safeParse({ date: sunday, recipe_id, batch_id }).success).toBe(false);
			expect(PatchPlanEntryRequest.safeParse({ is_batch: true }).success).toBe(false);
			// Existing cooking records remain readable after retiring batch scheduling.
			await db.$client`UPDATE plan_entries SET is_batch = true WHERE id = ${batch_id}`;
			expect(dailyNutrition(await listPlan(sunday, sunday))).toEqual({ totals: null, partial: false });
			const lunch = { recipe_id, batch_id, meal: 'Lunch' as const, servings: 1 };
			const dates = ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07'];
			for (const date of dates) {
				await db.$client`INSERT INTO plan_entries (id, date, recipe_id, batch_id, meal, servings, position, created_at)
					VALUES (${randomUUID()}, ${date}, ${recipe_id}, ${batch_id}, 'Lunch', 1, 0, ${new Date().toISOString()})`;
				const entries = await listPlan(date, date);
				expect(entries).toMatchObject([{ ...lunch }]);
				expect(dailyNutrition(entries).totals?.kcal).toBe(45);
			}
			expect((await groceryData(sunday)).contributions).toMatchObject([{ grams: 400 }, { grams: 400 }, { grams: 400 }]);
			expect((await groceryData(dates[0]!)).contributions).toEqual([]);
			await expect(patchPlanEntry(batch_id, { servings: 3 })).rejects.toMatchObject({ status: 409 });
			await expect(patchPlanEntry(batch_id, { date: '2027-01-05' })).rejects.toMatchObject({ status: 409 });
			await expect(removePlanEntry(batch_id)).rejects.toMatchObject({ status: 409 });
			const backup = ExportFile.parse(JSON.parse(JSON.stringify(await exportAll())));
			expect(backup.chapters).toMatchObject([{ id: 's', rules: { stars: 4 } }, { id: 'm', members: [mealId] }]);
			await importAll(backup, true);
			expect(await listPlan(dates[0]!, dates[0]!)).toMatchObject([lunch]);
			await patchPlanEntry(batch_id, { shopped: true });
			expect((await groceryData(sunday)).contributions).toEqual([]);
			await patchRecipe(recipe_id, { archived: true });
			expect((await exportAll()).chapters).toEqual(backup.chapters);
			expect(await getRecipe(mealId)).toMatchObject({ rating: 5, cookingNotes: 'Less salt', totalMinutes: 21 });
			await patchRecipe(mealId, { rating: null });
			expect((await getRecipe(mealId))?.rating).toBeNull();
			expect(await listRecipes({ tag: ['≤400 kcal/serving'] })).toEqual([]);
			await expect(db.$client`UPDATE recipe_versions SET title = 'changed'`).rejects.toThrow(/immutable/);
		} finally {
			await db.$client.end();
		}
	} finally {
		if (created) await admin`DROP DATABASE ${admin(name)}`;
		await admin.end();
		rmSync(dir, { recursive: true, force: true });
	}
});
