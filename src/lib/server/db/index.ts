import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';
import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { resolve } from 'node:path';
import { env } from '$env/dynamic/private';
import { importSqlite } from './import-sqlite';
import * as schema from './schema';

// No connection is opened during the SvelteKit build.
const client = postgres(env.DATABASE_URL || '', { max: 5, idle_timeout: 30, connect_timeout: 10 });
export const db = drizzle(client, { schema });

export async function runMigrations() {
	if (!env.DATABASE_URL) throw new Error('DATABASE_URL must point to a PostgreSQL database');
	await migrate(db, { migrationsFolder: resolve(env.MIGRATIONS_DIR || 'drizzle') });
	if (env.DATABASE_PATH) await importSqlite(client, env.DATABASE_PATH);
}
