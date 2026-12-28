import { inArray, sql } from 'drizzle-orm';
import { db } from './db';
import { foods } from './db/schema';
import { normalizeName } from '$lib/food-sources';
import { Nutrients } from '$lib/schema';
import type { Food } from '$lib/types';
import { uuid } from '$lib/uuid';

type FoodRow = typeof foods.$inferSelect;

function toFood(r: FoodRow): Food {
	return { id: r.id, name: r.name, source: r.source, source_id: r.sourceId, nutrients: Nutrients.parse(JSON.parse(r.nutrientsPer100g)) };
}

export async function getFoods(ids: string[]): Promise<Record<string, Food>> {
	const unique = [...new Set(ids)];
	if (unique.length === 0) return {};
	const rows = await db.select().from(foods).where(inArray(foods.id, unique));
	return Object.fromEntries(rows.map((r) => [r.id, toFood(r)]));
}

/**
 * Stores a food and returns its id. Database foods are cached by
 * (source, source_id), so the same entry is only ever stored once; foods
 * typed in by hand always get a new row.
 */
export async function saveFood(food: Omit<Food, 'id'>): Promise<string> {
	const [stored] = await db.insert(foods)
		.values({
			id: uuid(),
			name: food.name,
			source: food.source,
			sourceId: food.source === 'manual' ? null : food.source_id,
			nutrientsPer100g: JSON.stringify(food.nutrients),
			createdAt: new Date().toISOString()
		})
		.onConflictDoUpdate({ target: [foods.source, foods.sourceId], set: { source: food.source } })
		.returning({ id: foods.id });
	return stored!.id;
}

/**
 * Earlier matches by ingredient name (normalised), newest winning: every
 * ingredient in any version that already points at a stored food. This is the
 * "reuse cached foods by name" step, so known ingredients need no lookup.
 */
export async function matchesByName(): Promise<Map<string, string>> {
	const rows = await db.execute<{ name: string; food_id: string }>(sql`
		SELECT i.value ->> 'name' AS name, i.value ->> 'food_id' AS food_id
		FROM recipe_versions AS v, jsonb_array_elements(v.ingredients::jsonb) AS i
		WHERE i.value ->> 'food_id' IN (SELECT id FROM foods)
		ORDER BY v.created_at ASC
	`);
	const map = new Map<string, string>();
	for (const r of rows) map.set(normalizeName(r.name), r.food_id);
	return map;
}
