<script lang="ts">
	import { browseHref, chips, filtered, readSelection } from '$lib/filters';
	import Membership from '$lib/components/Membership.svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import type { SubmitFunction } from '@sveltejs/kit';
	import { syncAfterWrite } from '$lib/offline';

	const refresh: SubmitFunction = () => async ({ result, update }) => {
		await update({ reset: false });
		if (result.type === 'success') void syncAfterWrite().catch(() => {});
	};
	let { data, form } = $props();
	const params = $derived(page.url.searchParams);
	const creating = $derived(params.get('new'));
	const rules = $derived(readSelection(params));
	const smart = $derived(creating === 'smart');
	let expanded = $state<string>();
	const recipes = $derived([...data.recipes].sort((a,b) => a.title.localeCompare(b.title)));
</script>
<svelte:head><title>Chapters · Recipe Box</title></svelte:head>
<div class="eyebrow">My cookbook</div>
<h1>{creating ? smart ? 'Save as chapter' : 'New chapter' : 'Chapters'}</h1>
{#if form?.message}<p class="error" role="alert">{form.message}</p>{/if}
{#if creating}
	<form method="POST" action="?/create&{params}" class="card">
		<label>Chapter name<input type="text" name="name" required maxlength="80" placeholder={smart ? 'High-protein dinners' : 'Rakı & Meze'} /></label>
		{#if smart}
			<p>Recipes will join automatically when they match these filters.</p>
			<div class="row">{#each chips(rules, []) as item}<span class="chip">{item.label}</span>{/each}</div>
			<p class="muted">{filtered(recipes, rules, []).length} matching now. Search text is excluded.</p>
		{:else}
			<p>Choose recipes now or add them from a recipe page.</p>
			<div class="choices">
				{#each recipes as r}
					<label><input type="checkbox" checked={params.get('recipe') === r.id} name="recipe" value={r.id} /> {r.title}</label>
				{/each}
			</div>
		{/if}
		<div class="row"><button class="btn primary">Create chapter</button><a href="/chapters">Cancel</a></div>
	</form>
{:else}
	<a class="btn primary" href="/chapters?new=manual">+ New chapter</a>
	<p class="muted">For a smart chapter, apply filters in the <a href="/">cookbook</a> and choose Save as chapter. The Chapters menu shows the first five shortcuts, pinned ones first.</p>
	{#each data.chapters as c, i (c.id)}
		<section class="card">
			<div class="eyebrow">{c.pinned ? 'Pinned · ' : ''}{c.rules ? 'Smart' : 'Manual'} · {filtered(recipes, {chapter:c.id}, data.chapters).length} recipes</div>
			<h2><a href={browseHref('', { chapter: c.id })}>{c.name}</a></h2>
			{#if c.rules}
				<a href={browseHref('', c.rules)}>{chips(c.rules, []).map(x => x.label).join(' · ')}</a>
			{:else}
				<details open={expanded === c.id} ontoggle={e => {
					if (e.currentTarget.open) expanded = c.id;
					else if (expanded === c.id) expanded = undefined;
				}}>
					<summary>Choose recipes</summary>
					{#if expanded === c.id}
					<div class="choices">
						{#each recipes as r (r.id)}<Membership chapter={c} recipe={r.id} label={r.title} />{/each}
					</div>
					{/if}
				</details>
			{/if}
			<form class="row" method="POST" action="?/update" use:enhance={refresh}>
				<input type="hidden" name="id" value={c.id} />
				<button class="btn small" name="action" value="pin">{c.pinned ? 'Unpin' : 'Pin'}</button>
				<button class="btn small" name="action" value="up" disabled={data.chapters[i-1]?.pinned !== c.pinned}>↑ Up</button>
				<button class="btn small" name="action" value="down" disabled={data.chapters[i+1]?.pinned !== c.pinned}>↓ Down</button>
			</form>
			<details>
				<summary>Rename or delete</summary>
				<form class="row" method="POST" action="?/update" use:enhance={refresh}>
					<input type="hidden" name="id" value={c.id} />
					<input type="text" name="name" value={c.name} aria-label="Chapter name" required maxlength="80" />
					<button class="btn small" name="action" value="rename">Rename</button>
					<button class="link-btn danger" name="action" value="delete" onclick={e => { if (!confirm('Delete this chapter? All recipes will be kept.')) e.preventDefault(); }}>Delete chapter</button>
				</form>
			</details>
		</section>
	{/each}
{/if}
<style>
	.card { margin-top: 16px; overflow-wrap: anywhere; }
	h2 { margin: 8px 0; }
	.row { margin: 14px 0; flex-wrap: wrap; }
	summary { cursor: pointer; padding: 8px 0; }
	.choices { max-height: 45dvh; overflow-y: auto; display: grid; gap: 8px; }
	.choices label { padding: 6px; }
</style>
