import { captureUrl, extractImageUrl, extractJsonLdRecipe, MAX_SOURCE_CHARS, webUrl, type Capture } from '@recipe-box/shared';

export async function openReview(origin: string, capture: Capture) {
	await browser.tabs.create({ url: captureUrl(origin, capture) });
}

// Firefox serializes this function into the active tab. Keep it self-contained.
function inspectPage(limit: number) {
	const metadata = document.querySelectorAll('script[type="application/ld+json" i],meta[property="og:image"],meta[name="twitter:image"]');
	const region = document.querySelector<HTMLElement>('.wprm-recipe-container, [itemtype$="/Recipe"], .tasty-recipes') ??
		document.querySelector('article') ?? document.querySelector('main') ?? document.body;
	return {
		url: location.href,
		title: document.title,
		metadata: Array.from(metadata, el => el.outerHTML).join('\n').slice(0, 3_000_000),
		selection: window.getSelection()?.toString().trim().slice(0, limit),
		text: region.innerText.trim().slice(0, limit)
	};
}

export async function inspectTab() {
	const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
	if (!tab?.id || !webUrl.safeParse(tab.url).success) throw new Error('Open a recipe on a website first.');
	const url = tab.url!;
	try {
		const [frame] = await browser.scripting.executeScript({
			target: { tabId: tab.id }, func: inspectPage, args: [MAX_SOURCE_CHARS]
		});
		const page = frame?.result;
		if (!page || page.url !== url) throw new Error();
		const data = extractJsonLdRecipe(page.metadata);
		const image = extractImageUrl(page.metadata, url);
		const imageUrl = webUrl.safeParse(image).success ? image : null;
		const content = page.selection || data || page.text;

		let recipe: { name?: unknown; recipeIngredient?: unknown } | undefined;
		if (data && !page.selection) {
			try {
				recipe = JSON.parse(data);
			} catch {
				// Long JSON-LD is capped for the assistant. Keep the excerpt as plain text.
			}
		}
		const capture: Capture = content ? { url, kind: recipe ? 'json-ld' : 'text', content, imageUrl } : { url };
		return {
			title: typeof recipe?.name === 'string' ? recipe.name : page.title,
			label: page.selection ? 'Highlighted text' : recipe ? 'Recipe found' : content ? 'Page text' : 'Link only',
			count: Array.isArray(recipe?.recipeIngredient) ? recipe.recipeIngredient.length : 0,
			capture
		};
	} catch {
		return { title: tab.title || url, label: 'Link only', count: 0, capture: { url } as Capture };
	}
}
