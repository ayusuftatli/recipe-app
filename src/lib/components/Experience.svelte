<script lang="ts">
	import { untrack } from 'svelte';
	import { refreshAfterNavigation } from '$lib/refresh';
	import { syncAfterWrite } from '$lib/offline';
	import type { RecipeDetail } from '$lib/types';

	let { recipe }: { recipe: RecipeDetail } = $props();
	let rating = $state(untrack(() => recipe.rating ?? null));
	let notes = $state(untrack(() => recipe.cookingNotes ?? ''));
	let saving = $state(false);
	let status = $state('');

	async function save() {
		saving = true;
		status = '';
		try {
			const res = await fetch('/api/recipes/' + recipe.id, {
				method: 'PATCH', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ rating, cookingNotes: notes || null })
			});
			if (!res.ok) throw new Error();
			status = 'Saved';
			void syncAfterWrite().catch(() => {});
			await refreshAfterNavigation();
		} catch {
			status = 'Could not save your experience. Try again.';
		} finally {
			saving = false;
		}
	}
</script>

<section class="card">
	<h2>My experience</h2>
	<strong>My rating</strong>
	<div class="row">
		{#each [1,2,3,4,5] as n}
			<button class="star" aria-label="{n} {n === 1 ? 'star' : 'stars'}" aria-pressed={rating === n}
				disabled={saving} onclick={() => { rating = n; status = ''; }}>{n <= (rating ?? 0) ? '★' : '☆'}</button>
		{/each}
		{#if rating}<button class="link-btn" disabled={saving} onclick={() => { rating = null; status = ''; }}>Remove rating</button>{/if}
	</div>
	<label>My cooking notes
		<textarea rows="3" maxlength="20000" bind:value={notes} oninput={() => status = ''} disabled={saving} placeholder="What would you change next time?"></textarea>
	</label>
	<p class="muted">Private to your cookbook. These notes stay across versions and are never sent to the recipe assistant.</p>
	<div class="row">
		<button class="btn primary" disabled={saving} onclick={save}>{saving ? 'Saving…' : 'Save experience'}</button>
		<span role="status">{status}</span>
	</div>
</section>
<style>
	section { margin-top: 24px; }
	h2 { margin-top: 0; }
	.star { color: var(--terra, var(--accent)); font-size: 1.8rem; cursor: pointer; background: none; border: 0; padding: 3px; min-height: 44px; }
	label { margin-top: 14px; }
	.muted { font-size: .86rem; }
</style>
