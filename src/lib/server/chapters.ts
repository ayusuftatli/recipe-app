import { asc, desc } from 'drizzle-orm';
import { db } from './db';
import { chapters, members } from './db/schema';

export async function listChapters(tx: Pick<typeof db, 'select'> = db) {
	const rows = await tx.select().from(chapters).orderBy(desc(chapters.pinned), asc(chapters.position), asc(chapters.id));
	const byChapter = new Map<string, string[]>();
	for (const { chapter, recipe } of await tx.select().from(members)) {
		const ids = byChapter.get(chapter) ?? [];
		ids.push(recipe);
		byChapter.set(chapter, ids);
	}
	return rows.map(c => ({ ...c, members: byChapter.get(c.id) ?? [] }));
}
