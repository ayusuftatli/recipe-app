import { MAX_SOURCE_CHARS, webUrl } from '@recipe-box/shared';
import { openReview } from '../capture';

export default defineBackground(() => {
	async function menus() {
		await browser.contextMenus.removeAll();
		if (!(await browser.storage.local.get('origin')).origin) return;
		for (const context of ['link', 'selection'] as const) {
			browser.contextMenus.create({
				id: context, contexts: [context], title: context === 'link' ? 'Open link in Recipe Box' : 'Send selection to Recipe Box',
				documentUrlPatterns: ['http://*/*', 'https://*/*'],
				...(context === 'link' && { targetUrlPatterns: ['http://*/*', 'https://*/*'] })
			});
		}
	}
	browser.runtime.onInstalled.addListener(menus);
	browser.runtime.onStartup.addListener(menus);
	browser.storage.onChanged.addListener(changes => { if (changes.origin) void menus(); });
	browser.contextMenus.onClicked.addListener(async info => {
		const { origin } = await browser.storage.local.get('origin');
		const selection = info.menuItemId === 'selection';
		const url = selection ? info.pageUrl : info.linkUrl;
		if (typeof origin !== 'string' || !url || !webUrl.safeParse(url).success) return;
		const content = info.selectionText?.trim().slice(0, MAX_SOURCE_CHARS);
		await openReview(origin, selection && content ? { url, kind: 'text', content, imageUrl: null } : { url });
	});
});
