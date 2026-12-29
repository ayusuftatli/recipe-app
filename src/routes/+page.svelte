<script lang="ts">
	import Filters from '$lib/components/Filters.svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { onMount } from 'svelte';
	import { beforeNavigate, goto, replaceState } from '$app/navigation';
	import Icon from '$lib/components/Icon.svelte';
	import RecipeCard from '$lib/components/RecipeCard.svelte';
	import { page } from '$app/state';
	import { readSelection, browseHref, chips } from '$lib/filters';
	import { photoUrl } from '$lib/format';

	let { data } = $props();
	const selection = $derived(page.state.selection ?? readSelection(page.url.searchParams));

	const desktop = new MediaQuery('(min-width: 1024px)');
	const narrow = new MediaQuery('(max-width: 559px)');
	let list = $state(false);
	onMount(() => {
		try { list = localStorage.getItem('recipe-layout') === 'list'; } catch { /* Storage unavailable */ }
		return () => clearTimeout(timer);
	});

	function setList(value: boolean) {
		list = value;
		try { localStorage.setItem('recipe-layout', value ? 'list' : 'grid'); } catch { /* Session only */ }
	}

	let timer: ReturnType<typeof setTimeout> | undefined;

	// Cancel the debounce as soon as the user follows a link, before the next page loads.
	beforeNavigate(() => clearTimeout(timer));

	const filtered = $derived(Boolean(data.q || chips(selection, data.chapters).length));

	function onSearch(e: Event) {
		const q = (e.currentTarget as HTMLInputElement).value;
		clearTimeout(timer);
		timer = setTimeout(() => {
			goto(browseHref(q, selection), { replaceState: true, keepFocus: true, noScroll: true });
		}, 200);
	}
</script>

<svelte:head><title>Recipe Box</title></svelte:head>

<div class="collection">
	<div class="eyebrow">My cookbook</div>
	<h1>{data.chapters.find(c => c.id === selection.chapter)?.name ?? (chips(selection, data.chapters).length ? 'Filtered recipes' : 'All recipes')}</h1>
</div>

<Filters rows={data.recipes} chapters={data.chapters} tags={data.tags} value={selection} change={s => replaceState(browseHref(data.q, s), { ...page.state, selection: $state.snapshot(s) })}>
	{#snippet toolbar()}
		<div class="toolbar">
			<form class="search" method="GET" action="/" onsubmit={(e) => e.preventDefault()}>
				<Icon name="search" />
				<input type="search" name="q" placeholder={narrow.current ? 'Search recipes' : 'Search title or ingredient'} value={data.q} oninput={onSearch} aria-label="Search" />
			</form>
		</div>
	{/snippet}
	{#snippet controls()}
		<div class="views" role="group" aria-label="Recipe layout">
			<button aria-label="Grid" aria-pressed={!list} onclick={() => setList(false)}><Icon name="grid" size={17} /> <span>Grid</span></button>
			<button aria-label="List" aria-pressed={list} onclick={() => setList(true)}><Icon name="form" size={18} /> <span>List</span></button>
		</div>
	{/snippet}
	{#snippet children(rows)}
		{#if rows.length === 0}
			{#if filtered}
				<p class="muted empty">No recipes match.</p>
			{:else}
				<div class="empty">
					<h2>No recipes yet</h2>
					<p class="muted">Paste a link, snap a photo of a recipe card, or type one in.</p>
				</div>
			{/if}
		{:else}
			<ul class="grid" class:list>
				{#each rows as r (r.id)}
					<li>
						<RecipeCard href={desktop.current ? browseHref(data.q, selection, r.id) : `/recipes/${r.id}`} title={r.title} recipe={r} photo={r.photo_path ? photoUrl(r.photo_path, 'thumb') : undefined} />
					</li>
				{/each}
			</ul>
		{/if}

	{/snippet}
</Filters>

<style>
	:global(.along) .grid:not(.list) { grid-template-columns: repeat(auto-fill,minmax(min(175px,100%),1fr)); }
	@media (width < 560px) {
		.views button[aria-pressed='true'] { display: none; }
		.views { border: 1px solid var(--border); border-radius: 10px; }
	}
	.search {
		position: relative;
		flex: 1;
	}
	.search :global(.icon) {
		position: absolute;
		left: 14px;
		top: 14px;
		color: var(--muted);
		pointer-events: none;
	}
	.search input[type='search'] {
		min-height: 48px;
		padding-left: 44px;
		border-radius: 9px;
	}
	.grid {
		list-style: none;
		padding: 0;
		margin: 0;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 14px;
	}
	@media (min-width: 560px) {
		.grid {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 720px) {
		.grid {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	.empty {
		margin-top: 48px;
		text-align: center;
	}
	.empty h2 {
		margin-top: 0;
	}
	.toolbar, .views, .views button {
		display: flex;
		align-items: center;
		gap: 12px;
	}
	.collection { margin-bottom: 28px; }
	.collection h1 { margin: 4px 0 0; overflow-wrap: anywhere; }
	.views { gap: 2px; }
	.views button {
		cursor: pointer;
		gap: 7px;
		background: transparent;
		border: 0;
		padding: 11px 15px;
		border-radius: 8px;
		font-size: .94rem;
	}
	.views button[aria-pressed='true'] {
		background: var(--text);
		color: var(--bg);
		border-color: var(--text);
	}

	.grid { gap: 30px clamp(16px, 1.6vw, 28px); }
	.grid.list { grid-template-columns: minmax(0, 1fr); gap: 0; }
	.grid li { min-width: 0; }
	@media (width < 1024px) {
		.collection { margin: 22px 0 16px; }
		.eyebrow { font-size: .66rem; }
		.toolbar { gap: 8px; }
		.views button { width: 44px; height: 44px; justify-content: center; padding: 0; }
		.views span { display: none; }
		.search { min-width: 0; }
		.search input[type='search'] { padding-left: 37px; }
		.search :global(.icon) { left: 10px; }

		.grid { gap: 22px 14px; }
	}
	@media (min-width: 1440px) {
		.grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
	}
</style>
