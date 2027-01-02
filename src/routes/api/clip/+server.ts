import { error, json } from '@sveltejs/kit';
import { Capture } from '@recipe-box/shared';
import { finalizeDraft, importHints } from '$lib/import';
import { SaveRecipeRequest } from '$lib/schema';
import { fetchImage, fetchRecipeSource, FetchPageError } from '$lib/server/fetch-page';
import { readBody } from '$lib/server/http';
import { LlmError, runAssistant } from '$lib/server/llm';
import { queueMatch } from '$lib/server/nutrition';
import { deletePhoto, savePhoto } from '$lib/server/photos';
import { llmLimiter } from '$lib/server/rate-limit';
import { createRecipe, recipeBySource } from '$lib/server/recipes';
import type { RequestHandler } from './$types';

async function clipPhoto(url: string) {
	const bytes = await fetchImage(url);
	return bytes ? savePhoto(bytes) : undefined;
}

async function saveClip(capture: Capture, address: string) {
	const { url } = capture;
	const existing = await recipeBySource(url);
	if (existing) return { ...existing, duplicate: true };
	if (!llmLimiter.hit(address)) error(429, 'Too many imports. Try again later.');

	const { imageUrl, content, kind } = 'content' in capture ? capture : await fetchRecipeSource(new URL(url));
	const result = await runAssistant({ message: url, source: { url, content, kind } });
	if (!result.ok || !result.reply.draft) error(422, 'Could not extract a recipe.');
	const draft = finalizeDraft(result.reply.draft);
	draft.source_url = url;
	if (!draft.title.trim() || !draft.ingredients.some(i => i.name.trim()) || !draft.steps.some(s => s.text.trim())) {
		error(422, 'The recipe needs a title, ingredients and instructions.');
	}
	const { tags, totalMinutes } = importHints(draft, result.reply);
	const parsed = SaveRecipeRequest.safeParse({ draft, tags, totalMinutes });
	if (!parsed.success) error(422, 'The extracted recipe is invalid.');
	const photoPath = imageUrl ? await clipPhoto(imageUrl).catch(() => undefined) : undefined;
	const id = await createRecipe(parsed.data.draft, tags, undefined, { totalMinutes, photoPath }).catch(async e => {
		if (photoPath) await deletePhoto(photoPath);
		throw e;
	});
	// The recipe is committed. A failed nutrition lookup must not prompt a retry.
	void queueMatch(id).catch(() => console.warn('Could not queue nutrition for clip', id));
	return { id, title: draft.title, duplicate: false };
}

// The single-user app runs one replica. Coalesce double clicks before starting a model request.
const pending = new Map<string, ReturnType<typeof saveClip>>();

export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	// Require a non-simple request in addition to the session checked by hooks.server.
	if (request.headers.get('x-recipe-box-clip') !== '1' ||
		request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') {
		error(415, 'Expected a JSON request from Recipe Box Clipper.');
	}
	const capture = await readBody(request, Capture);
	const running = pending.get(capture.url);
	const job = running ?? saveClip(capture, getClientAddress());
	if (!running) pending.set(capture.url, job);
	try {
		const result = await job;
		return json(running ? { ...result, duplicate: true } : result);
	} catch (e) {
		if (e instanceof FetchPageError) error(422, 'Could not read the recipe page.');
		if (e instanceof LlmError) error(502, 'The recipe assistant is unavailable.');
		throw e;
	} finally {
		if (!running) pending.delete(capture.url);
	}
};
