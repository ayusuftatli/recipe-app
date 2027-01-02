export const MAX_SOURCE_CHARS = 15_000;

function isRecipeNode(node: Record<string, unknown>): boolean {
	const t = node['@type'];
	return t === 'Recipe' || (Array.isArray(t) && t.includes('Recipe'));
}

function findRecipe(node: unknown): Record<string, unknown> | null {
	if (Array.isArray(node)) {
		for (const item of node) {
			const found = findRecipe(item);
			if (found) return found;
		}
		return null;
	}
	if (node && typeof node === 'object') {
		const obj = node as Record<string, unknown>;
		if (isRecipeNode(obj)) return obj;
		return findRecipe(obj['@graph']) ?? findRecipe(obj['mainEntity']);
	}
	return null;
}

function findJsonLdRecipe(html: string): Record<string, unknown> | null {
	const re = /<script[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
	for (const match of html.matchAll(re)) {
		let data: unknown;
		try {
			data = JSON.parse(match[1]!.trim());
		} catch {
			continue;
		}
		const recipe = findRecipe(data);
		if (recipe) return recipe;
	}
	return null;
}

/** Finds a schema.org Recipe in the page's JSON-LD blocks; returns it as JSON text or null. */
export function extractJsonLdRecipe(html: string): string | null {
	const recipe = findJsonLdRecipe(html);
	if (!recipe) return null;
	// Drop bulky fields the model doesn't need.
	const { review, aggregateRating, video, image, author, publisher, ...rest } = recipe;
	void [review, aggregateRating, video, image, author, publisher];
	return JSON.stringify(rest).slice(0, MAX_SOURCE_CHARS);
}

/** schema.org `image` may be a URL, an ImageObject, or a list of either; the first one wins. */
function jsonLdImage(image: unknown): string | null {
	if (typeof image === 'string') return image;
	if (Array.isArray(image)) {
		for (const item of image) {
			const found = jsonLdImage(item);
			if (found) return found;
		}
		return null;
	}
	if (image && typeof image === 'object') return jsonLdImage((image as Record<string, unknown>)['url']);
	return null;
}

function metaContent(html: string, name: string): string | null {
	for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
		if (!new RegExp(`(?:property|name)\\s*=\\s*["']?${name}["'\\s/>]`, 'i').test(tag)) continue;
		const content = /content\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
		if (content) return decodeEntities(content[1] ?? content[2] ?? '');
	}
	return null;
}

/**
 * The page's one recipe picture as an absolute http(s) URL: the Recipe's
 * JSON-LD image when present, else the page's og:image / twitter:image.
 */
export function extractImageUrl(html: string, pageUrl: string): string | null {
	const candidate = jsonLdImage(findJsonLdRecipe(html)?.['image']) ?? metaContent(html, 'og:image') ?? metaContent(html, 'twitter:image');
	if (!candidate?.trim()) return null;
	try {
		const url = new URL(candidate.trim(), pageUrl);
		return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
	} catch {
		return null;
	}
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', frac12: '½', frac14: '¼', frac34: '¾', deg: '°' };

function decodeEntities(s: string): string {
	return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e: string) => {
		if (e[0] === '#') {
			const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
			return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
		}
		return ENTITIES[e.toLowerCase()] ?? m;
	});
}

/** Readable text from an HTML page (no dependency; good enough to hand to an LLM). */
export function htmlToText(html: string): string {
	let s = html.replace(/<!--[\s\S]*?-->/g, ' ');
	s = s.replace(/<(script|style|noscript|svg|head|nav|footer|form|iframe)\b[\s\S]*?<\/\1>/gi, ' ');
	s = s.replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6]|tr|section|article|ul|ol)>/gi, '\n');
	s = s.replace(/<li\b[^>]*>/gi, '\n- ');
	s = s.replace(/<[^>]+>/g, ' ');
	s = decodeEntities(s);
	s = s
		.split('\n')
		.map((line) => line.replace(/\s+/g, ' ').trim())
		.filter(Boolean)
		.join('\n');
	return s.slice(0, MAX_SOURCE_CHARS);
}
