<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { syncAfterWrite } from '$lib/offline';
	import type { Chapter } from '$lib/filters';
	let { chapter, recipe, label }: { chapter: Chapter; recipe: string; label: string } = $props();
	const included = $derived(chapter.members.includes(recipe));
	let busy = $state(false);
	let failed = $state(false);
</script>

<form method="POST" action="/chapters?/update" use:enhance={() => {
	busy = true;
	return async ({ result }) => {
		failed = result.type !== 'success';
		if (!failed) {
			await invalidateAll();
			void syncAfterWrite().catch(() => {});
		}
		busy = false;
	};
}}>
	<input type="hidden" name="id" value={chapter.id} />
	<input type="hidden" name="recipe" value={recipe} />
	<button class="chip" class:active={included} aria-pressed={included} disabled={busy} name="action" value={included ? 'remove' : 'add'}>
		{included ? '✓' : '+'} {label}
	</button>
	{#if failed}<span class="error" role="alert">Could not update chapter.</span>{/if}
</form>

<style>
	button { max-width: 100%; overflow-wrap: anywhere; white-space: normal; text-align: left; }
</style>
