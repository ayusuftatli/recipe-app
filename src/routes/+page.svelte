<script lang="ts">
	import { onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import Icon from '$lib/components/Icon.svelte';
	import RecipeCard from '$lib/components/RecipeCard.svelte';
	import { photoUrl } from '$lib/format';

	let { data } = $props();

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

	const filtered = $derived(Boolean(data.q || data.tag));

	function href(params: { q?: string; tag?: string }): string {
		const sp = new URLSearchParams();
		if (params.q) sp.set('q', params.q);
		if (params.tag) sp.set('tag', params.tag);
		const s = sp.toString();
		return s ? `/?${s}` : '/';
	}

	function onSearch(e: Event) {
		const q = (e.currentTarget as HTMLInputElement).value;
		clearTimeout(timer);
		timer = setTimeout(() => {
			goto(href({ q, tag: data.tag }), { replaceState: true, keepFocus: true, noScroll: true });
		}, 200);
	}
</script>

<svelte:head><title>Recipe Box</title></svelte:head>

<div class="collection">
	<div>
		<div class="eyebrow">My cookbook</div>
		<h1>{data.tag || 'All recipes'}</h1>
	</div>
	<a class="btn primary" href="/recipes/new"><Icon name="plus" /> Add recipe</a>
</div>

<div class="toolbar">
	<form class="search" method="GET" action="/" onsubmit={(e) => e.preventDefault()}>
		<Icon name="search" />
		<input type="search" name="q" placeholder="Search title or ingredient" value={data.q} oninput={onSearch} aria-label="Search" />
		{#if data.tag}<input type="hidden" name="tag" value={data.tag} />{/if}
	</form>
	<div class="views" role="group" aria-label="Recipe layout">
		<button aria-pressed={!list} onclick={() => setList(false)}><Icon name="grid" size={17} /> Grid</button>
		<button aria-pressed={list} onclick={() => setList(true)}><Icon name="form" size={18} /> List</button>
	</div>
</div>

{#if data.tags.length}
	<div class="chips">
		<a class="chip" class:active={!data.tag} href={href({ q: data.q })}>All</a>
		{#each data.tags as t (t)}
			<a class="chip" class:active={data.tag === t} href={href({ q: data.q, tag: data.tag === t ? '' : t })}>{t}</a>
		{/each}
	</div>
{/if}

{#if data.recipes.length === 0}
	{#if filtered}
		<p class="muted empty">No recipes match.</p>
	{:else}
		<div class="empty">
			<h1>No recipes yet</h1>
			<p class="muted">Paste a link, snap a photo of a recipe card, or type one in.</p>
			<a class="btn primary" href="/recipes/new"><Icon name="plus" /> Add your first recipe</a>
		</div>
	{/if}
{:else}
	<p class="count muted" aria-live="polite">{data.recipes.length} {data.recipes.length === 1 ? 'recipe' : 'recipes'}</p>
	<ul class="grid" class:list>
		{#each data.recipes as r (r.id)}
			<li>
				<RecipeCard href="/recipes/{r.id}" title={r.title} tags={r.tags} photo={r.photo_path ? photoUrl(r.photo_path, 'thumb') : undefined} />
			</li>
		{/each}
	</ul>
{/if}

{#if data.recipes.length > 0 || filtered}
	<a class="fab" href="/recipes/new"><Icon name="plus" /> Add recipe</a>
{/if}

<style>
	.collection, .views { display: none; }
	.search {
		position: relative;
		margin-top: 12px;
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
		border-radius: 12px;
	}
	.chips {
		display: flex;
		gap: 8px;
		overflow-x: auto;
		/* Bleeds to the screen edge so a cut-off chip shows there is more to scroll to. */
		margin: 0 -16px;
		padding: 12px 16px 4px;
		scrollbar-width: none;
	}
	.chips .chip {
		min-height: 36px;
	}
	.count {
		margin: 10px 0 8px;
		font-size: 0.9rem;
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
	.empty h1 {
		margin-top: 0;
	}
	.empty .btn {
		margin-top: 8px;
	}
	/* Floats over the list within thumb reach, above the tab bar and in line with the page column. */
	.fab {
		position: fixed;
		right: max(16px, calc(50% - 364px));
		bottom: calc(16px + var(--tabbar, 0px) + env(safe-area-inset-bottom));
		z-index: 10;
		display: inline-flex;
		align-items: center;
		gap: 8px;
		min-height: 52px;
		padding: 0 20px 0 16px;
		border-radius: 999px;
		background: var(--accent);
		color: var(--accent-text);
		font-weight: 600;
		text-decoration: none;
		box-shadow: var(--shadow);
	}

	@media (min-width: 1024px) {
		.fab, .empty .btn { display: none; }
		.collection, .toolbar, .views, .views button {
			display: flex;
			align-items: center;
			gap: 12px;
		}
		.collection { justify-content: space-between; margin: 0 0 28px; }
		.collection h1 { margin: 4px 0 0; overflow-wrap: anywhere; }
		.collection .btn { flex: none; background: var(--terra); border-color: var(--terra); }
		.search { flex: 1; margin: 0; }
		.search input[type='search'] { border-radius: 9px; }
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
		.views button[aria-pressed='true'], .chips .chip.active {
			background: var(--text);
			color: var(--bg);
			border-color: var(--text);
		}
		.chips { flex-wrap: wrap; padding-top: 18px; }
		.count { margin: 16px 0 14px; }
		.grid { gap: 30px clamp(16px, 1.6vw, 28px); }
		.grid.list { grid-template-columns: minmax(0, 1fr); gap: 0; }
		.grid li { min-width: 0; }
	}
	@media (min-width: 1440px) {
		.grid { grid-template-columns: repeat(5, minmax(0, 1fr)); }
	}
</style>
