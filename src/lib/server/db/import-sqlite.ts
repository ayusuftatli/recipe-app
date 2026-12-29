import type postgres from 'postgres';
import { isDeepStrictEqual } from 'node:util';

// Fixed table names in foreign-key order, with the old SQLite 0/1 columns.
const tables = [
	['foods', 'id'],
	['recipes', 'id', 'archived'],
	['recipe_versions', 'id'],
	['plan_entries', 'id', 'shopped'],
	['grocery_manual', 'id'],
	['grocery_checks', 'key', 'checked'],
	['pantry_staples', 'key', 'needed'],
	['grocery_terms', 'name_key']
] as const;

/** Run before accepting requests. A failed transfer leaves the source intact and no partial copy. */
export async function importSqlite(client: postgres.Sql, path: string) {
	const counts = await client.begin(async (sql) => {
		await sql`LOCK TABLE drizzle.sqlite_import IN EXCLUSIVE MODE`;
		if ((await sql`SELECT 1 FROM drizzle.sqlite_import`).length) return;

		const { DatabaseSync } = await import('node:sqlite');
		const source = new DatabaseSync(path, { readOnly: true });
		const counts: Record<string, number> = {};
		try {
			source.exec('BEGIN');
			for (const [table, key, flag] of tables) {
				await sql`LOCK TABLE ${sql(table)} IN EXCLUSIVE MODE`;
				if ((await sql`SELECT 1 FROM ${sql(table)} LIMIT 1`).length) {
					throw new Error(`SQLite import requires empty tables. Found data in ${table}.`);
				}

				// Order by the primary key in both databases to verify every field after insertion.
				const rows = source.prepare(`SELECT * FROM ${table} ORDER BY ${key}`).all().map((row) => {
					if (!flag) return { ...row };
					if (row[flag] !== 0 && row[flag] !== 1) throw new Error(`Invalid ${table}.${flag}`);
					return { ...row, [flag]: row[flag] === 1 };
				});
				for (let i = 0; i < rows.length; i += 250) {
					await sql`INSERT INTO ${sql(table)} ${sql(rows.slice(i, i + 250))}`;
				}
				// Later migrations add columns with defaults. Compare only the original SQLite fields.
				if (!rows.length) { counts[table] = 0; continue; }
				const copy = await sql`SELECT ${sql(Object.keys(rows[0]!))} FROM ${sql(table)} ORDER BY ${sql(key)} COLLATE "C"`;
				if (!isDeepStrictEqual(rows, Array.from(copy))) throw new Error(`Could not verify ${table}`);
				counts[table] = rows.length;
			}
			const missing = await sql`SELECT 1 FROM recipes r LEFT JOIN recipe_versions v
				ON v.id = r.current_version_id AND v.recipe_id = r.id WHERE v.id IS NULL LIMIT 1`;
			if (missing.length) throw new Error('Invalid current recipe version in SQLite');
			await sql`INSERT INTO drizzle.sqlite_import (row_counts) VALUES (${JSON.stringify(counts)}::jsonb)`;
			return counts;
		} finally {
			source.close();
		}
	});
	if (counts) console.info('[database] Verified SQLite import into PostgreSQL', counts);
}
