<script lang="ts">
	import RecipeChat from '$lib/components/RecipeChat.svelte';
	import RecipeEditor from '$lib/components/RecipeEditor.svelte';
	import { versionToDraft } from '$lib/types';

	let { data } = $props();
	let editor = $state<ReturnType<typeof RecipeEditor>>();
</script>

<svelte:head><title>Edit {data.recipe.current.title} · Recipe Box</title></svelte:head>

{#key data.recipe.current.id}
	<RecipeEditor
		bind:this={editor}
		draft={versionToDraft(data.recipe.current)}
		totalMinutes={data.recipe.totalMinutes} autoSauce={data.recipe.autoSauce}
		tags={data.recipe.tags}
		allTags={data.allTags}
		recipeId={data.recipe.id}
		photoPath={data.recipe.photo_path}
		versionNumber={data.recipe.current.version_number}
	>
		{#snippet afterTitle()}
			<RecipeChat
				getCurrent={() => editor?.getDraft() ?? null}
				onDraft={(d, reply) => editor?.setDraft(d, reply)}
				placeholder="Describe a change, e.g. “use 3 eggs and add 1 tsp cumin”"
				intro="Tell the assistant what to change, or edit the form directly. Nothing is saved until you press Save."
			/>
		{/snippet}
	</RecipeEditor>
{/key}
