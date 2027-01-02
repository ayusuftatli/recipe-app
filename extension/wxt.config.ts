import { defineConfig } from 'wxt';

export default defineConfig({
	modules: ['@wxt-dev/module-svelte'],
	manifestVersion: 3,
	zip: { artifactTemplate: 'recipe-box-{{version}}-{{browser}}.zip', zipSources: false },
	manifest: {
		name: 'Recipe Box Clipper',
		description: 'Save recipes, links and highlighted text directly to your cookbook.',
		icons: { 192: 'icon.png' },
		action: { default_title: 'Save to Recipe Box', default_icon: 'icon.png' },
		optional_host_permissions: ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*', 'http://[::1]/*'],
		permissions: ['activeTab', 'scripting', 'storage', 'contextMenus'],
		browser_specific_settings: {
			gecko: {
				id: 'clipper@recipe-box.local',
				strict_min_version: '140.0',
				data_collection_permissions: { required: ['websiteContent', 'browsingActivity'] }
			}
		}
	}
});
