<script lang="ts">
	import { TIME_TAGS } from '$lib/categories';
	import { browseHref } from '$lib/filters';
	import { NEEDS_SERVINGS, NUTRITION_TAGS, tagLabel } from '$lib/tags';

	let { tags, partialCalories, recipeId, totalMinutes }: {
		tags: string[];
		partialCalories?: boolean;
		recipeId?: string;
		totalMinutes?: number | null;
	} = $props();

	const groups = $derived([
		{ name: 'Tags', values: tags.filter(t => !NUTRITION_TAGS.includes(t) && t !== NEEDS_SERVINGS && !(totalMinutes && TIME_TAGS.includes(t))) },
		{ name: 'Nutrition', values: tags.filter(t => NUTRITION_TAGS.includes(t) || t === NEEDS_SERVINGS) }
	]);
</script>

{#each groups as group}
	{#if group.values.length}
		<div class="row">
			<strong class="muted">{group.name}</strong>
			{#each group.values as tag (tag)}
				{#if !recipeId}
					<span class="chip">{tagLabel(tag, partialCalories)}</span>
				{:else if tag === NEEDS_SERVINGS}
					<a class="chip" href="/recipes/{recipeId}/edit#servings">Add servings</a>
				{:else}
					<a class="chip" href={browseHref('', { tags: [tag] })}>{tagLabel(tag, partialCalories)}</a>
				{/if}
			{/each}
		</div>
	{/if}
{/each}

<style>
	.row { margin: 10px 0; gap: 6px; }
	strong { font-size: 0.85rem; margin-right: 4px; }
	.chip { white-space: normal; overflow-wrap: anywhere; }
	a:hover { border-color: var(--accent); }
</style>
