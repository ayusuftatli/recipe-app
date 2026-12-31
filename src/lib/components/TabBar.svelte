<script lang="ts">
	import Icon, { type IconName } from './Icon.svelte';

	import { getFilterMenu } from '$lib/filter-menu';
	const menu = getFilterMenu();
	let { tabs }: { tabs: { href: string; label: string; icon: IconName; current: boolean }[] } = $props();
</script>

<nav class="tabbar" aria-label="Sections">
	{#each tabs as tab (tab.href)}
		<a href={tab.href} class:current={tab.current} aria-current={tab.current ? 'page' : undefined}>
			<Icon name={tab.icon} size={22} />
			{tab.label}
		</a>
	{/each}
	{#if menu.control}
		<button aria-expanded={menu.control.expanded} onclick={menu.control.show}>
			<Icon name="filters" size={22} /> Filters
			{#if menu.control.count}<span>{menu.control.count}</span>{/if}
		</button>
	{/if}
</nav>

<style>
	.tabbar {
		position: sticky;
		top: calc(60px + env(safe-area-inset-top));
		z-index: 10;
		display: flex;
		margin-bottom: 16px;
		background: var(--surface);
		border-bottom: 1px solid var(--border);
	}
	button { padding: 0; background: transparent; border: 0; position: relative; cursor: pointer; }
	button span { position: absolute; top: 0; left: 55%; border-radius: 12px; padding: 1px 5px; background: var(--accent); color: var(--accent-text); font-size: .68rem; }
	a, button {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 2px;
		height: 58px;
		color: var(--muted);
		font-size: 0.75rem;
		font-weight: 600;
		text-decoration: none;
	}
	a.current {
		color: var(--accent);
	}
	@media (width < 1024px) {
		.tabbar { background: var(--bg); gap: 4px; padding-block: 5px; }
		a, button { height: 52px; border-radius: 14px; gap: 3px; }
		a.current { background: var(--accent-soft); }
		@media (width < 380px) {
			.tabbar { gap: 0; padding-inline: 3px; }
			a, button { font-size: .67rem; }
		}
	}
</style>
