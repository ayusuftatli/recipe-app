import { and, asc, eq, gte, lte, or, sql } from 'drizzle-orm';
import { error } from '@sveltejs/kit';
import { batchProblem } from '$lib/batches';
import { computeNutrition, nutrientsByFood } from '$lib/nutrition';
import { Ingredient } from '$lib/schema';
import { getFoods } from './foods';
import type { AddPlanEntryRequest, PatchPlanEntryRequest } from '$lib/schema';
import type { PlanEntry } from '$lib/types';
import { uuid } from '$lib/uuid';
import { db } from './db';
import { planEntries, recipes, recipeVersions } from './db/schema';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** The next free place at the end of a day. */
async function endOfDay(tx: Tx, date: string): Promise<number> {
	await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${date}))`);
	const [row] = await tx
		.select({ max: sql<number | null>`max(${planEntries.position})` })
		.from(planEntries)
		.where(eq(planEntries.date, date));
	return (row?.max ?? -1) + 1;
}

/** The plan from `from` to `to` (both included), in day order and, within a day, the order the entries were put there. */
export async function listPlan(from: string, to: string): Promise<PlanEntry[]> {
	const rows = await db
		.select({
			id: planEntries.id,
			date: planEntries.date,
			recipe_id: planEntries.recipeId,
			servings: planEntries.servings,
			position: planEntries.position,
			shopped: planEntries.shopped,
			is_batch: planEntries.isBatch,
			batch_id: planEntries.batchId,
			meal: planEntries.meal,
			ingredients: recipeVersions.ingredients,
			title: recipeVersions.title,
			recipe_servings: recipeVersions.servings,
			photo_path: recipes.photoPath
		})
		.from(planEntries)
		.innerJoin(recipes, eq(recipes.id, planEntries.recipeId))
		.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
		.where(and(gte(planEntries.date, from), lte(planEntries.date, to)))
		.orderBy(asc(planEntries.date), asc(planEntries.position), asc(planEntries.createdAt));

	const parsed = rows.map(({ ingredients, ...entry }) => ({
		entry, ingredients: Ingredient.array().parse(JSON.parse(ingredients))
	}));
	const ids = parsed.flatMap(r => r.ingredients.flatMap(i => i.food_id ? [i.food_id] : []));
	const foods = nutrientsByFood(await getFoods(ids));
	return parsed.map(({ entry, ingredients }) => {
		const result = computeNutrition({ ingredients, servings: entry.recipe_servings, yield_g: null }, foods);
		return { ...entry, perServing: result.perServing, partial: result.missing.length > 0 };
	});
}

// Include allocations outside the displayed week.
export async function listBatches() {
	const used = db.select({
		id: planEntries.batchId,
		total: sql<number>`sum(${planEntries.servings})`.as('used')
	}).from(planEntries).groupBy(planEntries.batchId).as('allocations');
	return db.select({
		id: planEntries.id, date: planEntries.date, recipe_id: planEntries.recipeId,
		title: recipeVersions.title, servings: planEntries.servings,
		remaining: sql<number>`round((${planEntries.servings} - coalesce(${used.total}, 0))::numeric, 9)::float8`
	}).from(planEntries)
		.innerJoin(recipes, eq(recipes.id, planEntries.recipeId))
		.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
		.leftJoin(used, eq(used.id, planEntries.id))
		.where(eq(planEntries.isBatch, true))
		.orderBy(asc(planEntries.date));
}

// Lock the batch before reading reservations so concurrent edits cannot spend the same portion.
async function lockBatch(tx: Tx, id: string) {
	await tx.select({ id: planEntries.id }).from(planEntries).where(eq(planEntries.id, id)).for('update');
}

async function checkBatch(tx: Tx, id: string) {
	const entries = await tx.select({
		id: planEntries.id, date: planEntries.date, recipe_id: planEntries.recipeId,
		servings: planEntries.servings, batch_id: planEntries.batchId, is_batch: planEntries.isBatch
	}).from(planEntries).where(or(eq(planEntries.id, id), eq(planEntries.batchId, id)));
	const problem = batchProblem(entries);
	if (problem) error(409, problem);
}

/** Puts a recipe at the end of a day. Returns the new entry's id, or null when the recipe does not exist. */
export async function addPlanEntry({ date, recipe_id, servings, batch_id, meal }: AddPlanEntryRequest): Promise<string | null> {
	return db.transaction(async (tx) => {
		const [recipe] = await tx.select({ id: recipes.id }).from(recipes).where(eq(recipes.id, recipe_id)).for('key share');
		if (!recipe) return null;
		if (batch_id) {
			const [batch] = await tx.select().from(planEntries).where(eq(planEntries.id, batch_id)).for('update');
			if (!batch?.isBatch || batch.recipeId !== recipe_id) error(409, 'This batch is unavailable.');
		}
		const id = uuid();
		await tx.insert(planEntries)
			.values({ id, date, recipeId: recipe_id, batchId: batch_id, meal,
				servings: servings ?? (batch_id ? 1 : null), position: await endOfDay(tx, date), createdAt: new Date().toISOString() });
		if (batch_id) await checkBatch(tx, batch_id);
		return id;
	});
}

/** Changes the servings, moves the entry to the end of another day, or puts it back on (or takes it off) the grocery list. */
export async function patchPlanEntry(id: string, patch: PatchPlanEntryRequest): Promise<boolean> {
	return db.transaction(async (tx) => {
		const [entry] = await tx.select().from(planEntries).where(eq(planEntries.id, id)).for('update');
		if (!entry) return false;
		const set: Partial<typeof planEntries.$inferInsert> = {};
		if (entry.batchId) {
			await lockBatch(tx, entry.batchId);
			if (patch.is_batch !== undefined || patch.shopped !== undefined)
				error(409, 'Shopping belongs to the cooking batch.');
		}
		if (patch.servings !== undefined) set.servings = patch.servings;
		if (patch.is_batch !== undefined) set.isBatch = patch.is_batch;
		if (patch.meal) set.meal = patch.meal;
		if (patch.is_batch ?? entry.isBatch) {
			set.meal = null;
			if (!entry.isBatch) {
				const [recipe] = await tx.select({ servings: recipeVersions.servings }).from(recipes)
					.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
					.where(eq(recipes.id, entry.recipeId));
				if (!recipe?.servings) error(409, 'Set servings in the recipe first.');
				set.servings = patch.servings ?? entry.servings ?? recipe.servings;
			}
		}
		if (patch.shopped !== undefined) set.shopped = patch.shopped;
		if (patch.date !== undefined && patch.date !== entry.date) {
			set.date = patch.date;
			set.position = await endOfDay(tx, patch.date);
		}
		if (Object.keys(set).length > 0) await tx.update(planEntries).set(set).where(eq(planEntries.id, id));
		if (entry.batchId || entry.isBatch || patch.is_batch) await checkBatch(tx, entry.batchId ?? id);
		return true;
	});
}

export async function removePlanEntry(id: string): Promise<boolean> {
	return db.transaction(async (tx) => {
		await lockBatch(tx, id);
		const [meal] = await tx.select({ id: planEntries.id }).from(planEntries).where(eq(planEntries.batchId, id)).limit(1);
		if (meal) error(409, 'Remove scheduled portions before deleting this batch.');
		return (await tx.delete(planEntries).where(eq(planEntries.id, id))).count > 0;
	});
}
