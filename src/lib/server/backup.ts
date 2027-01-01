import { sql } from 'drizzle-orm';
import { EXPORT_FORMAT, EXPORT_VERSION, type ExportFile } from '$lib/backup';
import { Ingredient, Nutrients, Step, Tags } from '$lib/schema';
import { db } from './db';
import { listChapters } from './chapters';
import { chapters, members, foods, groceryChecks, groceryManual, groceryTerms, pantryStaples, planEntries, recipes, recipeVersions } from './db/schema';
import { photoExists } from './photos';

export async function exportAll(): Promise<ExportFile> {
	return db.transaction(async (tx) => {
		return {
			format: EXPORT_FORMAT,
			version: EXPORT_VERSION,
			exported_at: new Date().toISOString(),
			chapters: await listChapters(tx),
			recipes: (await tx.select().from(recipes)).map((r) => ({
				id: r.id,
				current_version_id: r.currentVersionId,
				tags: Tags.parse(JSON.parse(r.tags)),
				photo_path: r.photoPath,
				totalMinutes: r.totalMinutes, rating: r.rating,
				cookingNotes: r.cookingNotes, autoSauce: r.autoSauce,
				archived: r.archived,
				created_at: r.createdAt,
				updated_at: r.updatedAt
			})),
			versions: (await tx.select().from(recipeVersions)).map((v) => ({
				id: v.id,
				recipe_id: v.recipeId,
				version_number: v.versionNumber,
				title: v.title,
				servings: v.servings,
				yield_g: v.yieldG,
				ingredients: Ingredient.array().parse(JSON.parse(v.ingredients)),
				steps: Step.array().parse(JSON.parse(v.steps)),
				notes: v.notes,
				source_url: v.sourceUrl,
				change_note: v.changeNote,
				created_at: v.createdAt
			})),
			foods: (await tx.select().from(foods)).map((f) => ({
				id: f.id,
				name: f.name,
				source: f.source,
				source_id: f.sourceId,
				nutrients: Nutrients.parse(JSON.parse(f.nutrientsPer100g)),
				created_at: f.createdAt
			})),
			plan: (await tx.select().from(planEntries)).map((e) => ({
				id: e.id,
				date: e.date,
				recipe_id: e.recipeId,
				servings: e.servings,
				position: e.position,
				is_batch: e.isBatch, batch_id: e.batchId, meal: e.meal,
				shopped: e.shopped,
				created_at: e.createdAt
			})),
			grocery_manual: (await tx.select().from(groceryManual)).map((m) => ({ id: m.id, name: m.name, created_at: m.createdAt })),
			staples: (await tx.select().from(pantryStaples)).map((s) => ({ key: s.key, name: s.name, needed: s.needed, created_at: s.createdAt })),
			grocery_terms: (await tx.select().from(groceryTerms)).map((t) => ({ name_key: t.nameKey, canonical: t.canonical, aisle: t.aisle, source: t.source, created_at: t.createdAt }))
		};
	}, { isolationLevel: 'repeatable read', accessMode: 'read only' });
}

async function isEmpty(tx: Parameters<Parameters<typeof db.transaction>[0]>[0]): Promise<boolean> {
	// Plan entries cannot exist without recipes. Shopping names are a cache and ticks belong to a shop in progress: neither counts.
	const [row] = await tx.execute<{ n: string }>(
		sql`SELECT (SELECT count(*) FROM chapters) + (SELECT count(*) FROM recipes) + (SELECT count(*) FROM foods)
			+ (SELECT count(*) FROM grocery_manual) + (SELECT count(*) FROM pantry_staples) AS n`
	);
	return row?.n === '0';
}

export interface ImportResult {
	recipes: number;
	versions: number;
	foods: number;
	plan: number;
	/** Recipes whose photo file is not on this server; they are restored without a photo. */
	photos_missing: number;
}

/**
 * Restores a checked backup as-is, in one transaction. With `replace`, what is
 * in the database goes first: recipes are removed whole (their versions and
 * plan entries with them, as on a hard delete); version rows are never edited.
 */
export async function importAll(data: ExportFile, replace: boolean): Promise<ImportResult | null> {
	let photosMissing = 0;
	const restored = await db.transaction(async (tx) => {
		await tx.execute(sql`LOCK TABLE recipes, recipe_versions, foods, plan_entries, grocery_manual, grocery_checks, pantry_staples, grocery_terms, chapters, chapter_members IN SHARE ROW EXCLUSIVE MODE`);
		if (!replace && !(await isEmpty(tx))) return false;
		if (replace) {
			await tx.delete(chapters);
			await tx.delete(recipes);
			await tx.delete(foods);
			await tx.delete(groceryManual);
			await tx.delete(groceryChecks);
			await tx.delete(pantryStaples);
			await tx.delete(groceryTerms);
		}
		for (const f of data.foods) {
			await tx.insert(foods)
				.values({ id: f.id, name: f.name, source: f.source, sourceId: f.source_id, nutrientsPer100g: JSON.stringify(f.nutrients), createdAt: f.created_at });
		}
		for (const r of data.recipes) {
			const hasPhoto = r.photo_path !== null && photoExists(r.photo_path);
			if (r.photo_path !== null && !hasPhoto) photosMissing++;
			await tx.insert(recipes)
				.values({
					id: r.id,
					currentVersionId: r.current_version_id,
					tags: JSON.stringify(r.tags),
					photoPath: hasPhoto ? r.photo_path : null,
					totalMinutes: r.totalMinutes, rating: r.rating,
					cookingNotes: r.cookingNotes, autoSauce: r.autoSauce,
					archived: r.archived,
					createdAt: r.created_at,
					updatedAt: r.updated_at
				});
		}
		for (const { members: ids, ...chapter } of data.chapters ?? []) {
			await tx.insert(chapters).values(chapter);
			for (const recipe of ids) await tx.insert(members).values({ chapter: chapter.id, recipe });
		}
		for (const v of data.versions) {
			await tx.insert(recipeVersions)
				.values({
					id: v.id,
					recipeId: v.recipe_id,
					versionNumber: v.version_number,
					title: v.title,
					servings: v.servings,
					yieldG: v.yield_g,
					ingredients: JSON.stringify(v.ingredients),
					steps: JSON.stringify(v.steps),
					notes: v.notes,
					sourceUrl: v.source_url,
					changeNote: v.change_note,
					createdAt: v.created_at
				});
		}
		for (const e of [...data.plan].sort((a, b) => Number(!!a.batch_id) - Number(!!b.batch_id))) {
			await tx.insert(planEntries)
				.values({ id: e.id, date: e.date, recipeId: e.recipe_id, servings: e.servings, position: e.position,
					isBatch: e.is_batch, batchId: e.batch_id, meal: e.meal, shopped: e.shopped, createdAt: e.created_at });
		}
		for (const m of data.grocery_manual) {
			await tx.insert(groceryManual).values({ id: m.id, name: m.name, createdAt: m.created_at });
		}
		for (const s of data.staples) {
			await tx.insert(pantryStaples).values({ key: s.key, name: s.name, needed: s.needed, createdAt: s.created_at });
		}
		for (const t of data.grocery_terms) {
			await tx.insert(groceryTerms)
				.values({ nameKey: t.name_key, canonical: t.canonical, aisle: t.aisle, source: t.source, createdAt: t.created_at })
				// Shopping names do not count as data that is already here (see isEmpty), so some may be.
				.onConflictDoNothing();
		}
		return true;
	});
	if (!restored) return null;
	return {
		recipes: data.recipes.length,
		versions: data.versions.length,
		foods: data.foods.length,
		plan: data.plan.length,
		photos_missing: photosMissing
	};
}
