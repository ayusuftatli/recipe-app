<script lang="ts">
	import { enhance } from '$app/forms';
	import { refreshAfterNavigation } from '$lib/refresh';
	import Icon from '$lib/components/Icon.svelte';
	import NutritionPanel from '$lib/components/NutritionPanel.svelte';
	import PlanDaySheet from '$lib/components/PlanDaySheet.svelte';
	import RecipeView from '$lib/components/RecipeView.svelte';
	import { pantryImage } from '$lib/pantry';
	import { photoUrl } from '$lib/format';
	import type { RecipeDraft } from '$lib/schema';

	let { data } = $props();
	const recipe = $derived(data.recipe);
	// Changes only when amounts do, so a background nutrition match (new version, same amounts)
	// doesn't reset the scaling controls or close cooking mode.
	const amountsKey = $derived(
		JSON.stringify([recipe.current.servings, recipe.current.yield_g, recipe.current.ingredients.map((i) => [i.id, i.qty, i.unit, i.grams])])
	);

	/** Open while a day is being picked; holds the servings to plan (null: as written). */
	let planning = $state<{ servings: number | null } | null>(null);

	async function saveScaled(draft: RecipeDraft, changeNote: string) {
		const res = await fetch(`/api/recipes/${recipe.id}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ draft, tags: recipe.tags, change_note: changeNote })
		});
		if (!res.ok) throw new Error(`Save failed (${res.status})`);
		await refreshAfterNavigation();
	}
</script>

<svelte:head><title>{recipe.current.title} · Recipe Box</title></svelte:head>

<div class="intro">
	{#if recipe.photo_path}
		<img class="hero" src={photoUrl(recipe.photo_path)} alt="" />
	{:else}
		<div class="hero illustration" style:--image={`url(${pantryImage(recipe.current.title)})`} aria-hidden="true"></div>
	{/if}

	{#if recipe.archived}
		<p class="card archived">This recipe is archived.</p>
	{/if}

	<div class="heading">
		<h1>
			{recipe.current.title}
			<a class="icon-btn" href="/recipes/{recipe.id}/edit#title" aria-label="Edit title"><Icon name="edit" size={18} /></a>
		</h1>
		<div class="row meta">
			{#each recipe.tags as t (t)}
				<a class="chip" href="/?tag={encodeURIComponent(t)}">{t}</a>
			{/each}
			<a class="link-btn version" href="/recipes/{recipe.id}/history" title="Version history">
				<Icon name="history" size={16} /> Version {recipe.current.version_number}
			</a>
		</div>
	</div>
</div>

{#key amountsKey}
	<RecipeView
		version={recipe.current}
		scalable
		pinCook
		onSaveScaled={saveScaled}
		onPlan={recipe.archived ? undefined : (servings) => (planning = { servings })}
	/>
{/key}
{#if planning}
	<PlanDaySheet
		recipeId={recipe.id}
		title={recipe.current.title}
		servings={planning.servings}
		recipeServings={recipe.current.servings}
		onClose={() => (planning = null)}
	/>
{/if}
<NutritionPanel recipeId={recipe.id} version={recipe.current} foods={data.foods} matching={data.matching} onChanged={refreshAfterNavigation} />

<form method="POST" action={recipe.archived ? '?/unarchive' : '?/archive'} use:enhance class="archive-form">
	<button class="link-btn quiet" type="submit">{recipe.archived ? 'Unarchive this recipe' : 'Archive this recipe'}</button>
</form>

<style>
	.hero {
		display: block;
		width: calc(100% + 32px);
		margin: 0 -16px;
		max-height: 50vh;
		object-fit: cover;
	}
	.archived {
		margin-top: 12px;
	}
	.version {
		margin-left: auto;
		gap: 6px;
	}
	.archive-form {
		margin-top: 24px;
	}

	.illustration { display: none; }
	.intro, .heading { display: contents; }
	@media (min-width: 1024px) {
		.intro { display: flex; align-items: center; gap: 30px; flex-wrap: wrap; }
		.heading { display: block; flex: 1; min-width: 0; }
		.illustration { display: block; background: var(--image) center / cover; }
		.hero { width: 28%; aspect-ratio: 4 / 3; margin: 0; border-radius: 12px; }
		h1 { margin-top: 0; }
		.archived { order: -1; width: 100%; }
	}
</style>
