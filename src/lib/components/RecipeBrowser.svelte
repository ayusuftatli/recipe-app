<script lang="ts">
	import Filters from './Filters.svelte';
	import CardMeta from './CardMeta.svelte';
	import { onDestroy, onMount } from 'svelte';
	import { beforeNavigate, goto, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { readSelection, browseHref } from '$lib/filters';
	import type { RecipeSummary } from '$lib/types';
	import Icon from './Icon.svelte';
	import RecipeThumb from './RecipeThumb.svelte';

	let { collection, selected }: {
		collection: { q: string; tags: string[]; recipes: RecipeSummary[] };
		selected: string;
	} = $props();
	const selection = $derived(page.state.selection ?? readSelection(page.url.searchParams));

	let results: HTMLDivElement;
	let timer: ReturnType<typeof setTimeout>;
	const cancel = () => clearTimeout(timer);
	beforeNavigate(cancel);
	onDestroy(cancel);
	onMount(() => {
		results.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
	});

	async function filter(q: string) {
		cancel();
		await goto(browseHref(q, selection, selected), { replaceState: true, noScroll: true, keepFocus: true });
		results.scrollTop = 0;
	}

	function search(q: string) {
		cancel();
		timer = setTimeout(() => filter(q), 200);
	}
</script>

<aside class="browser" aria-label="Recipe collection">
	<div class="filters" bind:this={results}>
		<div class="eyebrow">My cookbook</div>
		<Filters compact rows={collection.recipes} chapters={page.data.chapters} tags={collection.tags}
			value={selection} change={s => { replaceState(browseHref(collection.q, s, selected), { ...page.state, selection: $state.snapshot(s) }); results.scrollTop = 0; }}>
			{#snippet toolbar()}
				<label class="search toolbar">
					<Icon name="search" size={18} />
					<input type="search" placeholder="Search title or ingredient" aria-label="Search recipes"
						value={collection.q} oninput={(e) => search(e.currentTarget.value)} />
				</label>
			{/snippet}
			{#snippet children(rows)}
				<div class="results">
					{#each rows as recipe (recipe.id)}
						<a href={browseHref(collection.q, selection, recipe.id)} data-sveltekit-replacestate
							aria-current={selected === recipe.id ? 'page' : undefined}>
							<RecipeThumb title={recipe.title} photo={recipe.photo_path} size={56} />
							<div class="caption">
								<div>{recipe.title}</div>
								<CardMeta {recipe} />
							</div>
						</a>
					{:else}
						<p class="muted">No matching recipes.</p>
					{/each}
				</div>
			{/snippet}
		</Filters>
	</div>
</aside>

<style>
	.browser { display: none; }
	@media (min-width: 1024px) {
		.browser {
			position: fixed;
			inset: var(--nav-height) auto 0 0;
			width: var(--browser);
			display: flex;
			flex-direction: column;
			border-right: 1px solid var(--border);
			background: light-dark(#f7f3e9, #1a1e1b);
		}
		.filters { overflow: auto; padding: 28px 16px 12px; border-bottom: 1px solid var(--border); }
		.search { position: relative; margin: 18px 0 10px; }
		.search :global(svg) { position: absolute; top: 13px; left: 10px; }
		.search input { padding-left: 34px; font-size: .88rem; }
		.results { overflow-y: auto; overscroll-behavior: contain; padding: 10px; scrollbar-width: thin; }
		a { display: flex; align-items: center; gap: 12px; padding: 12px 10px; text-decoration: none; color: var(--text); border-radius: 12px; margin-bottom: 3px; }
		a:hover { background: var(--sunk); }
		a[aria-current] { background: var(--accent-soft); box-shadow: inset 3px 0 var(--accent); }
		.caption { min-width: 0; font: 18px/1.18 Georgia, serif; overflow-wrap: anywhere; }

	}
</style>
