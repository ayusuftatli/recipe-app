import { fail, redirect } from '@sveltejs/kit';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '$lib/server/db';
import { chapters, members, recipes } from '$lib/server/db/schema';
import { listChapters } from '$lib/server/chapters';
import { listRecipes } from '$lib/server/recipes';
import { browseHref, chips, readSelection } from '$lib/filters';
import { uuid } from '$lib/uuid';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ recipes: await listRecipes() });

export const actions: Actions = {
	create: async ({ request, url }) => {
		const form = await request.formData();
		const name = String(form.get('name') ?? '').trim();
		const { chapter, ...rules } = readSelection(url.searchParams);
		const smart = url.searchParams.get('new') === 'smart';
		if (!name || name.length > 80 || chapter || (smart && !chips(rules, []).length)) return fail(400, { message: 'Check the chapter name and filters.' });
		const id = uuid();
		await db.transaction(async tx => {
			await tx.execute(sql`LOCK TABLE chapters IN SHARE ROW EXCLUSIVE MODE`);
			await tx.insert(chapters).values({
				id, name, rules: smart ? rules : null,
				position: sql`(SELECT coalesce(max(position), -1) + 1 FROM chapters)`
			});
			if (!smart) {
				const ids = new Set(form.getAll('recipe').map(String));
				for (const recipe of ids) await tx.insert(members).values({ chapter: id, recipe });
			}
		});
		redirect(303, browseHref('', { chapter: id }));
	},
	update: async ({ request }) => {
		const form = await request.formData();
		const id = String(form.get('id'));
		const action = form.get('action');
		return db.transaction(async tx => {
			await tx.execute(sql`LOCK TABLE chapters IN SHARE ROW EXCLUSIVE MODE`);
			const rows = await listChapters(tx);
			const current = rows.find(c => c.id === id);
			if (!current) return fail(404, { message: 'Chapter no longer exists.' });
			const where = eq(chapters.id, id);
			if (action === 'delete') await tx.delete(chapters).where(where);
			else if (action === 'pin') await tx.update(chapters).set({ pinned: !current.pinned }).where(where);
			else if (action === 'rename') {
				const name = String(form.get('name') ?? '').trim();
				if (!name || name.length > 80) return fail(400, { message: 'Check the chapter name.' });
				await tx.update(chapters).set({ name }).where(where);
			} else if (action === 'up' || action === 'down') {
				const next = rows[rows.indexOf(current) + (action === 'up' ? -1 : 1)];
				if (next && next.pinned === current.pinned) {
					await tx.update(chapters).set({ position: next.position }).where(where);
					await tx.update(chapters).set({ position: current.position }).where(eq(chapters.id, next.id));
				}
			} else if (!current.rules && (action === 'add' || action === 'remove')) {
				const recipe = String(form.get('recipe'));
				if (action === 'remove') await tx.delete(members).where(and(eq(members.chapter, id), eq(members.recipe, recipe)));
				else {
					const [row] = await tx.select({ id: recipes.id }).from(recipes).where(eq(recipes.id, recipe));
					if (!row) return fail(404, { message: 'Recipe no longer exists.' });
					await tx.insert(members).values({ chapter: id, recipe }).onConflictDoNothing();
				}
			} else return fail(400, { message: 'Unknown chapter action.' });
			return { message: '' };
		});
	}
};
