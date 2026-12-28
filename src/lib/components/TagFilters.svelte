<script lang="ts">
	import { CATEGORY_GROUPS, TIME_TAGS } from '$lib/categories';
	import { toggleTag } from '$lib/collection';
	import { BANDS, NUTRITION_TAGS, NEEDS_SERVINGS } from '$lib/tags';

	let { tags, selected, change, compact = false }: {
		tags: string[];
		selected: string[];
		change: (tags: string[]) => void;
		compact?: boolean;
	} = $props();

	const groups = {
		Nutrition: NUTRITION_TAGS,
		Time: TIME_TAGS,
		...CATEGORY_GROUPS,
		Other: ['sauce', NEEDS_SERVINGS]
	};
	const known = new Set(Object.values(groups).flat());
	const available = $derived(Object.entries({ ...groups, Custom: tags.filter((t) => !known.has(t)) })
		.map(([label, values]) => ({ label, values: values.filter((t) => tags.includes(t) && !selected.includes(t)) }))
		.filter((g) => g.values.length));
	const quick = $derived(compact ? [] : [...BANDS, 'sauce', NEEDS_SERVINGS].filter((t) => tags.includes(t) && !selected.includes(t)));
</script>

{#if tags.length || selected.length}
	<div class="chips" class:compact role="group" aria-label="Recipe filters">
		{#if selected.length}
			<button class="chip" onclick={() => change([])}>Clear all</button>
			{#each selected as tag (tag)}
				<button class="chip active" aria-label="Remove {tag}" onclick={() => change(toggleTag(selected, tag))}>{tag} ×</button>
			{/each}
		{/if}
		{#if available.length}
			<select aria-label="Add filter" onchange={(e) => {
				const tag = e.currentTarget.value;
				e.currentTarget.value = '';
				if (tag) change(toggleTag(selected, tag));
			}}>
				<option value="">+ Add filter</option>
				{#each available as group}
					<optgroup label={group.label}>
						{#each group.values as tag}<option value={tag}>{tag}</option>{/each}
					</optgroup>
				{/each}
			</select>
		{/if}
		{#if !selected.length}
			{#each quick as tag}
				<button class="chip" onclick={() => change([tag])}>{tag}</button>
			{/each}
		{/if}
	</div>
{/if}

<style>
	.chips { display: flex; flex-wrap: wrap; gap: 8px; margin: 14px 0 8px; align-items: center; }
	.chip, select { font-size: .88rem; cursor: pointer; min-height: 38px; max-width: 100%; }
	.chip { white-space: normal; overflow-wrap: anywhere; }
	select { width: auto; field-sizing: content; padding: 5px 12px; border-radius: 999px; font-weight: 600; color: var(--accent); background: var(--accent-soft); }
	.compact { max-height: 24vh; overflow-y: auto; gap: 5px; }
	.compact .chip, .compact select { font-size: .8rem; min-height: 32px; }
</style>
