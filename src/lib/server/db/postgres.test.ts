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
		const { createRecipe, listRecipes, saveRecipe, restoreVersion, listVersions, getRecipe, listCurrentRecipes, recipeCollection } = await import('../recipes');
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
			const id = await createRecipe(draft, ['citrus']);
			expect(await listRecipes({ q: '% lime', tag: ['citrus'] })).toMatchObject([{ id }]);
			const saves = await Promise.all(Array.from({ length: 10 }, (_, i) =>
				saveRecipe(id, { ...draft, title: 'Edit ' + i }, [])
			));
			expect(saves.every((s) => s?.created)).toBe(true);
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
			await restoreVersion(mealId, 1);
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
