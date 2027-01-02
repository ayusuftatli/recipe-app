<script lang="ts">
	import { onMount } from 'svelte';
	import Filters from './Filters.svelte';
	import CardMeta from './CardMeta.svelte';
	import type { Chapter, Selection } from '$lib/filters';
	import type { RecipeSummary } from '$lib/types';
	import Icon from './Icon.svelte';
	import RecipeThumb from './RecipeThumb.svelte';
	let dialog: HTMLDialogElement;

	let {
		chapters, selection = $bindable({}), title,
		onPick,
		onClose,
		busy = false,
		error = ''
	}: {
		chapters: Chapter[]; selection?: Selection; title: string;
		onPick: (recipe: RecipeSummary) => void;
		onClose: () => void;
		/** A pick is being saved: no second one meanwhile. */
		busy?: boolean;
		error?: string;
	} = $props();

	let includeSauces = $state(false);
	let recipes = $state<RecipeSummary[]>([]);
	let status = $state<'loading' | 'ready' | 'failed'>('loading');
	let q = $state('');
	let timer: ReturnType<typeof setTimeout> | undefined;
	// Answers can arrive out of order while typing; only the latest search counts.
	let latest = 0;

	async function search() {
		const mine = ++latest;
		try {
			const res = await fetch(`/api/recipes?q=${encodeURIComponent(q)}`);
			if (mine !== latest) return;
			if (!res.ok) throw new Error();
			recipes = (await res.json()) as RecipeSummary[];
			status = 'ready';
		} catch {
			if (mine === latest) status = 'failed';
		}
	}

	function onInput() {
		clearTimeout(timer);
		timer = setTimeout(search, 200);
	}

	onMount(() => {
		const modal = dialog;
		modal.showModal();
		void search();
		return () => {
			clearTimeout(timer);
			modal.close();
		};
	});
</script>

<dialog bind:this={dialog} aria-labelledby="picker-title" closedby="any" onclose={onClose}>
	<header>
		<h2 id="picker-title">{title}</h2>
		<button type="button" class="icon-btn" aria-label="Close" onclick={() => dialog.close()}>
			<Icon name="close" size={22} />
		</button>
	</header>
	<Filters picker rows={recipes} {chapters} value={selection} change={s => selection = s} hideSauces={!includeSauces && !q.trim()}>
		{#snippet toolbar()}
			<div class="search toolbar">
				<Icon name="search" />
				<input type="search" placeholder="Search title or ingredient" bind:value={q} oninput={onInput} aria-label="Search recipes" />
			</div>
		{/snippet}
		{#snippet children(visible)}
			{#if !q.trim() && recipes.some((r) => r.tags.includes('sauce'))}
				<button class="chip" class:active={includeSauces} aria-pressed={includeSauces}
					onclick={() => (includeSauces = !includeSauces)}>Include sauces</button>
			{/if}
			{#if error}<p class="error" role="alert">{error}</p>{/if}

			{#if status === 'loading'}
				<p class="muted">Loading recipes…</p>
			{:else if status === 'failed'}
				<p class="error">The recipes could not be loaded. Are you online?</p>
			{:else if visible.length === 0}
				<p class="muted">{q.trim() ? 'No recipes match.' : 'No meals to show.'}</p>
			{:else}
				<ul>
					{#each visible as r (r.id)}
						<li>
							<button type="button" disabled={busy} onclick={() => onPick(r)}>
								<RecipeThumb title={r.title} photo={r.photo_path} />
								<span class="text">
									<span class="name">{r.title}</span>
									<CardMeta recipe={r} />
								</span>
							</button>
						</li>
					{/each}
				</ul>
			{/if}
		{/snippet}
	</Filters>
</dialog>

<style>
	:global(body:has(#picker-title)) { overflow: hidden; }
	dialog {
		width: min(600px, calc(100% - 24px));
		max-height: 82dvh;
		margin: auto;
		padding: 0 18px 12px;
		border: 1px solid var(--border);
		border-radius: 18px;
		color: var(--text);
		background: var(--surface);
		box-shadow: var(--shadow);
	}
	dialog::backdrop { background: rgb(15 33 28 / .4); }
	dialog[open] { display: flex; flex-direction: column; }
	header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding: 10px 0;
	}
	h2 { margin: 0; font: 1.4rem Georgia, serif; }
	dialog :global(.results) { overflow-y: auto; overscroll-behavior: contain; }
	.search {
		position: relative;
	}
	.search :global(.icon) {
		position: absolute;
		left: 14px;
		top: 14px;
		color: var(--muted);
		pointer-events: none;
	}
	.search input {
		min-height: 48px;
		padding-left: 44px;
		border-radius: 12px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li button {
		display: flex;
		align-items: center;
		gap: 12px;
		width: 100%;
		min-height: 64px;
		padding: 8px 0;
		border: none;
		border-bottom: 1px solid var(--line);
		background: none;
		text-align: left;
		cursor: pointer;
	}
	li button:hover { background: var(--accent-soft); }
	li button:focus-visible { outline-offset: -2px; }
	li button:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.text {
		min-width: 0;
	}
	.name {
		display: block;
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
</style>
