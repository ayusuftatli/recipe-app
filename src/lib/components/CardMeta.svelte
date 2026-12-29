<script lang="ts">
	import { TIME_TAGS } from '$lib/categories';
	import type { CardData } from '$lib/types';
	let { recipe }: { recipe: CardData } = $props();
	const n = $derived(recipe.perServing);
	const time = $derived(recipe.totalMinutes ? recipe.totalMinutes + ' min' : TIME_TAGS.find(t => recipe.tags.includes(t)));
	const facts = $derived([time, n && Math.round(n.kcal) + ' kcal', n && Number(n.protein_g.toFixed(1)) + ' g protein'].filter(Boolean));
</script>

{#if facts.length}
	<span class="facts">{facts.join(' · ')}{recipe.partialCalories ? ' (partial)' : ''}</span>
{/if}
{#if recipe.rating}
	<span class="stars" aria-label="{recipe.rating} out of 5 stars">{'★'.repeat(recipe.rating)}{'☆'.repeat(5 - recipe.rating)}</span>
{/if}

<style>
	.facts, .stars { display: block; margin-top: 5px; font: .82rem/1.45 system-ui; color: var(--muted); }
	.stars { color: var(--terra, var(--accent)); letter-spacing: 2px; font-size: .95rem; }
</style>
