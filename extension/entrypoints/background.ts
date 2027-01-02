import { MAX_SOURCE_CHARS, webUrl, type Capture } from '@recipe-box/shared';
import { inspectTab } from '../capture';
import { save, sitePermission } from '../save';

export default defineBackground(() => {
	async function menus() {
		await browser.contextMenus.removeAll();
		for (const context of ['link', 'selection'] as const) {
			browser.contextMenus.create({
				id: context, contexts: [context], title: context === 'link' ? 'Save link to Recipe Box' : 'Save selection to Recipe Box',
				documentUrlPatterns: ['http://*/*', 'https://*/*'],
				...(context === 'link' && { targetUrlPatterns: ['http://*/*', 'https://*/*'] })
			});
		}
	}
	async function status(tabId: number, text: string, title: string, color: string) {
		// A tab can close while the import continues.
		await Promise.all([
			browser.action.setBadgeBackgroundColor({ tabId, color }),
			browser.action.setBadgeText({ tabId, text }),
			browser.action.setTitle({ tabId, title })
		]).catch(() => {});
	}

	const busy = new Set<number>();
	async function clip(tabId: number, capture: () => Promise<Capture>) {
		if (busy.has(tabId)) return;
		busy.add(tabId);
		try {
			const { origin } = await browser.storage.local.get('origin');
			if (typeof origin !== 'string' || !await browser.permissions.contains(sitePermission(origin))) {
				await browser.runtime.openOptionsPage();
				await status(tabId, '!', 'Connect your cookbook, then click again.', '#a05a00');
				return;
			}
			await status(tabId, '…', 'Saving to Recipe Box…', '#465661');
			const result = await save(origin, await capture());
			await status(tabId, result.duplicate ? '=' : '✓',
				(result.duplicate ? 'Already in Recipe Box • ' : 'Saved • ') + result.title, '#246338');
		} catch (e) {
			const message = e instanceof Error && !(e instanceof TypeError) ? e.message : 'Check your connection and Recipe Box address.';
			await status(tabId, '!', message, '#ab3024');
		} finally {
			busy.delete(tabId);
		}
	}

	browser.runtime.onInstalled.addListener(menus);
	browser.runtime.onStartup.addListener(menus);
	browser.action.onClicked.addListener(tab => {
		if (tab.id !== undefined) return clip(tab.id, () => inspectTab(tab));
	});
	browser.contextMenus.onClicked.addListener((info, tab) => {
		const selection = info.menuItemId === 'selection';
		const url = selection ? info.pageUrl : info.linkUrl;
		if (tab?.id === undefined || !url || !webUrl.safeParse(url).success) return;
		const content = info.selectionText?.trim().slice(0, MAX_SOURCE_CHARS);
		return clip(tab.id, async () => selection && content ? { url, kind: 'text', content, imageUrl: null } : { url });
	});
});
