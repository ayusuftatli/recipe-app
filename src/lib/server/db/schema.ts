import { type AnyPgColumn, pgTable, jsonb, primaryKey, text, integer, doublePrecision, boolean, unique, index } from 'drizzle-orm/pg-core';

export const recipes = pgTable('recipes', {
	id: text('id').primaryKey(),
	// Points at recipe_versions.id. Not a declared FK: the two tables reference
	// each other, and the pair is always written inside one transaction.
	currentVersionId: text('current_version_id').notNull(),
	tags: text('tags').notNull().default('[]'),
	totalMinutes: doublePrecision('total_minutes'),
	rating: integer('rating'),
	cookingNotes: text('cooking_notes'),
	autoSauce: boolean('auto_sauce').notNull().default(true),
	photoPath: text('photo_path'),
	archived: boolean('archived').notNull().default(false),
	createdAt: text('created_at').notNull(),
	updatedAt: text('updated_at').notNull()
});

/** IMMUTABLE: insert only. */
export const recipeVersions = pgTable(
	'recipe_versions',
	{
		id: text('id').primaryKey(),
		recipeId: text('recipe_id')
			.notNull()
			// Cascade only fires on a hard delete of the whole recipe (settings screen).
			.references(() => recipes.id, { onDelete: 'cascade' }),
		versionNumber: integer('version_number').notNull(),
		title: text('title').notNull(),
		servings: doublePrecision('servings'),
		yieldG: doublePrecision('yield_g'),
		ingredients: text('ingredients').notNull(),
		steps: text('steps').notNull(),
		notes: text('notes'),
		sourceUrl: text('source_url'),
		changeNote: text('change_note'),
		createdAt: text('created_at').notNull()
	},
	(t) => [unique().on(t.recipeId, t.versionNumber), index('recipe_versions_recipe_idx').on(t.recipeId)]
);

export const foods = pgTable(
	'foods',
	{
		id: text('id').primaryKey(),
		name: text('name').notNull(),
		source: text('source', { enum: ['usda', 'off', 'manual'] }).notNull(),
		sourceId: text('source_id'),
		nutrientsPer100g: text('nutrients_per_100g').notNull(),
		createdAt: text('created_at').notNull()
	},
	(t) => [unique().on(t.source, t.sourceId)]
);

/** The meal plan: one recipe on one calendar day. Refers to the recipe, so it always shows the current version. */
export const planEntries = pgTable(
	'plan_entries',
	{
		id: text('id').primaryKey(),
		/** 'YYYY-MM-DD', as the user's calendar has it. */
		date: text('date').notNull(),
		recipeId: text('recipe_id')
			.notNull()
			.references(() => recipes.id, { onDelete: 'cascade' }),
		/** null: the recipe as written. */
		servings: doublePrecision('servings'),
		position: integer('position').notNull(),
		isBatch: boolean('is_batch').notNull().default(false),
		batchId: text('batch_id').references((): AnyPgColumn => planEntries.id),
		meal: text('meal', { enum: ['Breakfast', 'Lunch', 'Dinner', 'Snack'] }),
		shopped: boolean('shopped').notNull().default(false),
		createdAt: text('created_at').notNull()
	},
	(t) => [index('plan_entries_date_idx').on(t.date), index('plan_batch_idx').on(t.batchId)]
);

// ---- Grocery list (spec 4.11). The list is computed from the plan; these hold only what cannot be derived. ----

/** Items typed in by hand. */
export const groceryManual = pgTable('grocery_manual', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	createdAt: text('created_at').notNull()
});

/** Ticks. `key` is an item key or `manual:<id>`; `sig` is the amount the tick was made for. */
export const groceryChecks = pgTable('grocery_checks', {
	key: text('key').primaryKey(),
	sig: text('sig').notNull(),
	// Unticking keeps the row, so the later of two changes can win when they arrive out of order.
	checked: boolean('checked').notNull(),
	checkedAt: text('checked_at').notNull()
});

/** Things that are always in the house, left off the list unless `needed` for this shop. */
export const pantryStaples = pgTable('pantry_staples', {
	key: text('key').primaryKey(),
	name: text('name').notNull(),
	needed: boolean('needed').notNull().default(false),
	createdAt: text('created_at').notNull()
});

/**
 * The name an ingredient goes by on the grocery list and its shop section,
 * per normalised ingredient name. Suggested by the LLM; a 'manual' row is the
 * user's own choice and is never overwritten.
 */
export const groceryTerms = pgTable('grocery_terms', {
	nameKey: text('name_key').primaryKey(),
	canonical: text('canonical').notNull(),
	aisle: text('aisle').notNull(),
	source: text('source', { enum: ['llm', 'manual'] }).notNull(),
	createdAt: text('created_at').notNull()
});

export const chapters = pgTable('chapters', {
	id: text('id').primaryKey(),
	name: text('name').notNull(),
	position: integer('position').notNull(),
	pinned: boolean('pinned').notNull().default(false),
	rules: jsonb('rules').$type<import('../../filters').Rules>()
});

export const members = pgTable('chapter_members', {
	chapter: text('chapter').notNull().references(() => chapters.id, { onDelete: 'cascade' }),
	recipe: text('recipe').notNull().references(() => recipes.id, { onDelete: 'cascade' })
}, (t) => [primaryKey({ columns: [t.chapter, t.recipe] })]);
