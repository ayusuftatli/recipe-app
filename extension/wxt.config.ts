import { defineConfig } from 'wxt';

export default defineConfig({
	modules: ['@wxt-dev/module-svelte'],
	manifestVersion: 3,
	zip: { artifactTemplate: 'recipe-box-{{version}}-{{browser}}.zip', zipSources: false },
	manifest: {
		name: 'Recipe Box Clipper',
		description: 'Bring recipes, links and highlighted text into Recipe Box for review.',
		icons: { 192: 'icon.png' },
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
