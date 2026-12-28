<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate, goto } from '$app/navigation';
	import { collectionHref, type Filters } from '$lib/collection';
	import { tagCaption } from '$lib/tags';
	import type { RecipeSummary } from '$lib/types';
	import Icon from './Icon.svelte';
	import RecipeThumb from './RecipeThumb.svelte';

	let { collection, selected }: {
		collection: Filters & { tags: string[]; recipes: RecipeSummary[] };
		selected: string;
	} = $props();

	let results: HTMLDivElement;
	let timer: ReturnType<typeof setTimeout>;
	const cancel = () => clearTimeout(timer);
	beforeNavigate(cancel);
	onDestroy(cancel);
	onMount(() => {
		results.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
	});

	async function filter(next: Filters) {
		cancel();
		await goto(collectionHref(next, selected), { replaceState: true, noScroll: true, keepFocus: true });
		results.scrollTop = 0;
	}

	function search(q: string) {
		cancel();
		timer = setTimeout(() => filter({ q, tag: collection.tag }), 200);
	}
</script>

<aside class="browser" aria-label="Recipe collection">
	<div class="filters">
		<div class="eyebrow">My cookbook</div>
		<label class="search">
			<Icon name="search" size={18} />
			<input type="search" placeholder="Search title or ingredient" aria-label="Search recipes"
				value={collection.q} oninput={(e) => search(e.currentTarget.value)} />
		</label>
		<div class="summary">
			<select aria-label="Filter by tag" value={collection.tag}
				onchange={(e) => filter({ q: collection.q, tag: e.currentTarget.value })}>
				<option value="">All recipes</option>
				{#each collection.tags as tag}
					<option value={tag}>{tag}</option>
				{/each}
			</select>
			<span class="muted" aria-live="polite">{collection.recipes.length} {collection.recipes.length === 1 ? 'recipe' : 'recipes'}</span>
		</div>
	</div>
	<div class="results" bind:this={results}>
		{#each collection.recipes as recipe (recipe.id)}
			<a href={collectionHref(collection, recipe.id)} data-sveltekit-replacestate
				aria-current={selected === recipe.id ? 'page' : undefined}>
				<RecipeThumb title={recipe.title} photo={recipe.photo_path} size={56} />
				<div class="caption">
					<div>{recipe.title}</div>
					{#if recipe.tags.length}<small>{tagCaption(recipe.tags, recipe.partialCalories)}</small>{/if}
				</div>
			</a>
		{:else}
			<p class="muted">No matching recipes.</p>
		{/each}
	</div>
</aside>

<style>
	.browser { display: none; }
	@media (min-width: 1024px) {
		.browser {
			position: fixed;
			inset: 0 auto 0 var(--rail);
			width: var(--browser);
			display: flex;
			flex-direction: column;
			border-right: 1px solid var(--border);
			background: light-dark(#f7f3e9, #1a1e1b);
		}
		.filters { padding: 28px 16px 12px; border-bottom: 1px solid var(--border); }
		.search { position: relative; margin: 18px 0 10px; }
		.search :global(svg) { position: absolute; top: 13px; left: 10px; }
		.search input { padding-left: 34px; font-size: .88rem; }
		.summary { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: .82rem; }
		.summary select { min-width: 0; width: auto; max-width: 62%; min-height: 34px; padding: 4px; background: transparent; border: 0; font-weight: 600; cursor: pointer; }
		.results { overflow-y: auto; overscroll-behavior: contain; padding: 10px; scrollbar-width: thin; }
		a { display: flex; align-items: center; gap: 12px; padding: 12px 10px; text-decoration: none; color: var(--text); border-radius: 12px; margin-bottom: 3px; }
		a:hover { background: var(--sunk); }
		a[aria-current] { background: var(--accent-soft); box-shadow: inset 3px 0 var(--accent); }
		.caption { min-width: 0; font: 18px/1.18 Georgia, serif; overflow-wrap: anywhere; }
		small { display: block; margin-top: 5px; font: .78rem system-ui; color: var(--muted); overflow-wrap: anywhere; }
	}
</style>
