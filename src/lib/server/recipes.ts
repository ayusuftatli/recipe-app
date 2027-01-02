import { and, desc, eq, sql } from 'drizzle-orm';
import { nutrientsByFood } from '$lib/nutrition';
import { matchesQuery, matchesTags } from '$lib/collection';
import { isCalculatedTag, cardData, tagsOf, type TagSource } from '$lib/tags';
import { getFoods } from './foods';
import { db } from './db';
import { recipes, recipeVersions } from './db/schema';
import { dropStaleFoodIds } from '$lib/food-sources';
import { Ingredient, Step, Tags, type RecipeDraft, type PatchRecipeRequest } from '$lib/schema';
import type { RecipeDetail, RecipeSummary, RecipeVersion, VersionMeta } from '$lib/types';
import { normalizeDraft, sameContent, versionToDraft } from '$lib/types';
import { uuid } from '$lib/uuid';

// NOTE: recipe_versions is insert-only. Nothing in this module (or anywhere
// else) may UPDATE or DELETE its rows; a DB trigger also rejects updates.

type VersionRow = typeof recipeVersions.$inferSelect;
type RecipeRow = typeof recipes.$inferSelect;

function parseJson<T>(text: string, schema: { parse: (v: unknown) => T }): T {
	return schema.parse(JSON.parse(text));
}

function toVersion(r: VersionRow): RecipeVersion {
	return {
		id: r.id,
		recipe_id: r.recipeId,
		version_number: r.versionNumber,
		title: r.title,
		servings: r.servings,
		yield_g: r.yieldG,
		ingredients: parseJson(r.ingredients, Ingredient.array()),
		steps: parseJson(r.steps, Step.array()),
		notes: r.notes,
		source_url: r.sourceUrl,
		change_note: r.changeNote,
		created_at: r.createdAt
	};
}

function parseTags(text: string): string[] {
	return parseJson(text, Tags);
}

function uniqueTags(tags: string[]): string[] {
	return [...new Set(tags.map((t) => t.trim().toLowerCase()).filter((t) => t && !isCalculatedTag(t)))].sort();
}

/** Warn about existing imports, including archived recipes, without blocking a new version. */
export async function recipeBySource(url: string) {
	const [match] = await db.select({ id: recipes.id, title: recipeVersions.title })
		.from(recipes)
		.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
		.where(eq(recipeVersions.sourceUrl, url))
		.orderBy(desc(recipes.updatedAt))
		.limit(1);
	return match;
}

export interface ListOptions {
	q?: string;
	tag?: string[];
	archived?: boolean;
}

/** Resolve the entire collection in one food lookup, never one per recipe. */
async function nutrientsFor(versions: TagSource[]) {
	const ids = versions.flatMap((v) => v.servings === null ? [] : v.ingredients.flatMap((i) => i.food_id ? [i.food_id] : []));
	return nutrientsByFood(await getFoods(ids));
}

export async function recipeCollection({ q, tag = [], archived = false }: ListOptions = {}) {
	const rows = await db
		.select({
			id: recipes.id,
			title: recipeVersions.title,
			servings: recipeVersions.servings,
			yield_g: recipeVersions.yieldG,
			ingredients: recipeVersions.ingredients,
			tags: recipes.tags,
			autoSauce: recipes.autoSauce,
			totalMinutes: recipes.totalMinutes,
			rating: recipes.rating,
			photo_path: recipes.photoPath,
			archived: recipes.archived,
			version_number: recipeVersions.versionNumber,
			updated_at: recipes.updatedAt
		})
		.from(recipes)
		.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
		.where(eq(recipes.archived, archived))
		.orderBy(desc(recipes.updatedAt));

	const versions = rows.map((r) => ({ ...r, ingredients: parseJson(r.ingredients, Ingredient.array()) }));
	const nutrients = await nutrientsFor(versions);
	const needle = q?.trim().toLowerCase() ?? '';
	const results: RecipeSummary[] = [];
	const labels = [];
	for (const v of versions) {
		const display = cardData(v, parseTags(v.tags), nutrients, v.autoSauce);
		if (matchesTags(display.tags, tag) && matchesQuery(v, needle)) {
			const { id, title, photo_path, archived, version_number, updated_at } = v;
			results.push({ id, totalMinutes: v.totalMinutes, rating: v.rating, title, photo_path, archived, version_number, updated_at, ...display });
		}
		labels.push(display);
	}
	return { recipes: results, tags: tagsOf(labels) };
}

export async function listRecipes(options: ListOptions = {}): Promise<RecipeSummary[]> {
	return (await recipeCollection(options)).recipes;
}

/** Only editable tags belong in the editor's suggestions. */
export async function allTags(): Promise<string[]> {
	const rows = await db.execute<{ value: string }>(
		sql`SELECT DISTINCT t.value AS value FROM recipes, jsonb_array_elements_text(recipes.tags::jsonb) AS t
			WHERE NOT recipes.archived ORDER BY t.value`
	);
	return rows.map((r) => r.value).filter((tag) => !isCalculatedTag(tag));
}

function toDetail(row: { recipe: RecipeRow; version: VersionRow }): RecipeDetail {
	return {
		id: row.recipe.id,
		tags: parseTags(row.recipe.tags),
		rating: row.recipe.rating,
		cookingNotes: row.recipe.cookingNotes,
		autoSauce: row.recipe.autoSauce,
		totalMinutes: row.recipe.totalMinutes,
		photo_path: row.recipe.photoPath,
		archived: row.recipe.archived,
		created_at: row.recipe.createdAt,
		updated_at: row.recipe.updatedAt,
		current: toVersion(row.version)
	};
}

export async function getRecipe(id: string): Promise<RecipeDetail | null> {
	const [row] = await db
		.select({ recipe: recipes, version: recipeVersions })
		.from(recipes)
		.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
		.where(eq(recipes.id, id));
	return row ? toDetail(row) : null;
}

/** Every non-archived recipe with its current version (the offline copy). */
export async function listCurrentRecipes(): Promise<RecipeDetail[]> {
	const rows = await db
		.select({ recipe: recipes, version: recipeVersions })
		.from(recipes)
		.innerJoin(recipeVersions, eq(recipeVersions.id, recipes.currentVersionId))
		.where(eq(recipes.archived, false))
		.orderBy(desc(recipes.updatedAt));
	const details = rows.map(toDetail);
	const nutrients = await nutrientsFor(details.map((r) => r.current));
	return details.map((r) => ({ ...r, ...cardData(r.current, r.tags, nutrients, r.autoSauce) }));
}

export async function listVersions(recipeId: string): Promise<VersionMeta[]> {
	return db
		.select({
			id: recipeVersions.id,
			version_number: recipeVersions.versionNumber,
			title: recipeVersions.title,
			change_note: recipeVersions.changeNote,
			created_at: recipeVersions.createdAt
		})
		.from(recipeVersions)
		.where(eq(recipeVersions.recipeId, recipeId))
		.orderBy(desc(recipeVersions.versionNumber));
}

export async function getVersion(recipeId: string, versionNumber: number): Promise<RecipeVersion | null> {
	const [row] = await db
		.select()
		.from(recipeVersions)
		.where(and(eq(recipeVersions.recipeId, recipeId), eq(recipeVersions.versionNumber, versionNumber)));
	return row ? toVersion(row) : null;
}

function versionValues(recipeId: string, versionNumber: number, draft: RecipeDraft, changeNote: string | undefined, now: string) {
	const d = normalizeDraft(draft);
	return {
		id: uuid(),
		recipeId,
		versionNumber,
		title: d.title,
		servings: d.servings,
		yieldG: d.yield_g,
		ingredients: JSON.stringify(d.ingredients),
		steps: JSON.stringify(d.steps),
		notes: d.notes ?? null,
		sourceUrl: d.source_url ?? null,
		changeNote: changeNote?.trim() || null,
		createdAt: now
	};
}

type Metadata = { totalMinutes?: number | null; autoSauce?: boolean };

/** Creates a recipe and its version 1. */
export async function createRecipe(draft: RecipeDraft, tags: string[], changeNote?: string, metadata: Metadata & { photoPath?: string } = {}): Promise<string> {
	const now = new Date().toISOString();
	const recipeId = uuid();
	const version = versionValues(recipeId, 1, draft, changeNote, now);
	await db.transaction(async (tx) => {
		await tx.insert(recipes)
			.values({
				id: recipeId,
				currentVersionId: version.id,
				photoPath: metadata.photoPath,
				totalMinutes: metadata.totalMinutes, autoSauce: metadata.autoSauce,
				tags: JSON.stringify(uniqueTags(tags)),
				createdAt: now,
				updatedAt: now
			});
		await tx.insert(recipeVersions).values(version);
	});
	return recipeId;
}

export interface SaveResult {
	version_number: number;
	/** false when the content was identical to the current version (only tags changed, if anything). */
	created: boolean;
}

/** Inserts a new version (if the content changed) and updates the tags. */
export async function saveRecipe(recipeId: string, draft: RecipeDraft, tags: string[], changeNote?: string, metadata: Metadata = {}): Promise<SaveResult | null> {
	return db.transaction(async (tx) => {
		// Read the version in a separate statement after the lock. A concurrent
		// save can create a version that wasn't visible when we started waiting.
		const [recipe] = await tx.select().from(recipes).where(eq(recipes.id, recipeId)).for('update');
		if (!recipe) return null;
		const [current] = await tx.select().from(recipeVersions).where(eq(recipeVersions.id, recipe.currentVersionId));
		if (!current) throw new Error('Missing current recipe version');

		const now = new Date().toISOString();
		const currentVersion = toVersion(current);
		const changes = {
			tags: JSON.stringify(uniqueTags(tags)),
			totalMinutes: metadata.totalMinutes,
			autoSauce: metadata.autoSauce,
			updatedAt: now
		};
		draft = { ...draft, ingredients: dropStaleFoodIds(currentVersion.ingredients, draft.ingredients) };

		if (sameContent(versionToDraft(currentVersion), draft)) {
			await tx.update(recipes).set(changes).where(eq(recipes.id, recipeId));
			return { version_number: currentVersion.version_number, created: false };
		}

		const next = (await latestVersionNumber(tx, recipeId)) + 1;
		const version = versionValues(recipeId, next, draft, changeNote, now);
		await tx.insert(recipeVersions).values(version);
		await tx.update(recipes)
			.set({ currentVersionId: version.id, ...changes })
			.where(eq(recipes.id, recipeId));
		return { version_number: next, created: true };
	});
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function latestVersionNumber(tx: Tx, recipeId: string): Promise<number> {
	const [row] = await tx
		.select({ max: sql<number>`max(${recipeVersions.versionNumber})` })
		.from(recipeVersions)
		.where(eq(recipeVersions.recipeId, recipeId));
	return row?.max ?? 0;
}

/** Restoring = inserting a new version that copies the old one's content. */
export async function restoreVersion(recipeId: string, versionNumber: number): Promise<number | null> {
	return db.transaction(async (tx) => {
		const [recipe] = await tx.select().from(recipes).where(eq(recipes.id, recipeId)).for('update');
		const [old] = await tx
			.select()
			.from(recipeVersions)
			.where(and(eq(recipeVersions.recipeId, recipeId), eq(recipeVersions.versionNumber, versionNumber)));
		if (!recipe || !old) return null;

		const now = new Date().toISOString();
		const next = (await latestVersionNumber(tx, recipeId)) + 1;
		const version = versionValues(recipeId, next, versionToDraft(toVersion(old)), `Restored from v${versionNumber}`, now);
		await tx.insert(recipeVersions).values(version);
		await tx.update(recipes).set({ currentVersionId: version.id, updatedAt: now }).where(eq(recipes.id, recipeId));
		return next;
	});
}

export async function patchRecipe(recipeId: string, patch: PatchRecipeRequest): Promise<boolean> {
	const set: Partial<typeof recipes.$inferInsert> = { updatedAt: new Date().toISOString() };
	if (patch.rating !== undefined) set.rating = patch.rating;
	if (patch.cookingNotes !== undefined) set.cookingNotes = patch.cookingNotes;
	if (patch.tags) set.tags = JSON.stringify(uniqueTags(patch.tags));
	if (patch.archived !== undefined) set.archived = patch.archived;
	return (await db.update(recipes).set(set).where(eq(recipes.id, recipeId))).count > 0;
}

/** Sets the photo and returns the previous photo path (so its files can be removed). */
export async function setPhoto(recipeId: string, photoPath: string | null): Promise<{ previous: string | null } | null> {
	return db.transaction(async (tx) => {
		const [row] = await tx.select().from(recipes).where(eq(recipes.id, recipeId)).for('update');
		if (!row) return null;
		await tx.update(recipes).set({ photoPath, updatedAt: new Date().toISOString() }).where(eq(recipes.id, recipeId));
		return { previous: row.photoPath };
	});
}

/**
 * Permanent delete, settings screen only. Removes the recipe row; its versions
 * go with it through the FK's ON DELETE CASCADE — history is never edited,
 * only dropped together with the recipe it belongs to.
 */
export async function hardDeleteRecipe(recipeId: string): Promise<{ photo_path: string | null } | null> {
	const [row] = await db.delete(recipes).where(eq(recipes.id, recipeId)).returning({ photo_path: recipes.photoPath });
	return row ?? null;
}
