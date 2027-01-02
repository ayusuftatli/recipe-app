import { extractImageUrl, extractJsonLdRecipe, MAX_SOURCE_CHARS, webUrl, type Capture } from '@recipe-box/shared';

// Firefox serializes this function into the active tab. Keep it self-contained.
function inspectPage(limit: number) {
	const metadata = document.querySelectorAll('script[type="application/ld+json" i],meta[property="og:image"],meta[name="twitter:image"]');
	const region = document.querySelector<HTMLElement>('.wprm-recipe-container, [itemtype$="/Recipe"], .tasty-recipes') ??
		document.querySelector('article') ?? document.querySelector('main') ?? document.body;
	return {
		url: location.href,
		metadata: Array.from(metadata, el => el.outerHTML).join('\n').slice(0, 3_000_000),
		selection: window.getSelection()?.toString().trim().slice(0, limit),
		text: region.innerText.trim().slice(0, limit)
	};
}

export async function inspectTab(tab: { id?: number; url?: string }): Promise<Capture> {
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

		if (!content) return { url };
		let kind: 'text' | 'json-ld' = 'text';
		if (data && !page.selection) {
			try {
				JSON.parse(data);
				kind = 'json-ld';
			} catch {
				// Long JSON-LD is capped for the assistant. Keep the excerpt as plain text.
			}
		}
		return { url, kind, content, imageUrl };
	} catch {
		return { url };
	}
}
