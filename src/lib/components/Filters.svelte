<script lang="ts" generics="T extends CardData & { id: string }">
	import { FilterSession } from '$lib/filter-session.svelte';
	import { type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { CATEGORY_GROUPS } from '$lib/categories';
	import { NEEDS_SERVINGS } from '$lib/tags';
	import { chips, filterParams, filtered, nutrients, personal, type Selection, type Chapter } from '$lib/filters';
	import type { CardData } from '$lib/types';

	let { rows, chapters, value, change, toolbar, controls, children, offline = false, compact = false, hideSauces = false, tags }:
		{ rows: T[]; chapters: Chapter[]; value: Selection; change: (s: Selection) => void;
			toolbar?: Snippet; controls?: Snippet; children: Snippet<[T[]]>; offline?: boolean; compact?: boolean;
			hideSauces?: boolean; tags?: string[] } = $props();
	const desktop = new MediaQuery('(min-width: 1024px)');
	const session = new FilterSession(() => value, next => change(next));
	const draft = $derived(session.draft);
	const open = $derived(session.open);
	let dialog: HTMLDialogElement;
	const applied = $derived(value);
	const current = $derived(draft ?? applied);
	const visible = $derived(filtered(rows, applied, chapters, hideSauces));
	const count = $derived(draft ? filtered(rows, draft, chapters, hideSauces).length : visible.length);
	const active = $derived(chips(applied, chapters));
	const groups = $derived({
		...CATEGORY_GROUPS,
		'Personal tags': [...new Set((tags ?? rows.flatMap(r => r.tags)).filter(personal))].sort(),
		'Recipe status': [NEEDS_SERVINGS]
	});
	const labels = ['Calories (kcal)', 'Protein (g)', 'Carbohydrates (g)', 'Fat (g)', 'Fibre (g)'];

	function update(next: Selection) {
		session.update(next);
	}
	function number(input: HTMLInputElement) {
		return Number.isFinite(input.valueAsNumber) ? Math.max(0, input.valueAsNumber) : undefined;
	}
	function range(key: typeof nutrients[number], side: 'min' | 'max', input: HTMLInputElement) {
		const bounds = { ...current[key], [side]: number(input) };
		update({ ...current, [key]: bounds.min === undefined && bounds.max === undefined ? undefined : bounds });
	}
	function show() {
		session.show(desktop.current);
		if (session.draft) dialog.showModal();
	}
</script>

{#snippet nutrient(index: number)}
	{@const key = nutrients[index]!}
	<div class="limits">
		<strong>{labels[index]}</strong>
		{#each ['min', 'max'] as side}
			<input type="number" step="any" min="0" inputmode="decimal" placeholder={side === 'min' ? 'Min' : 'Max'}
				aria-label="{labels[index]} {side}" value={side === 'min' ? current[key]?.min : current[key]?.max}
				oninput={e => range(key, side === 'min' ? 'min' : 'max', e.currentTarget)} />
		{/each}
	</div>
{/snippet}

{#snippet fields()}
	<div class="row">
		<strong>Filters</strong>
		<button class="link-btn" onclick={() => update({})}>Clear filters</button>
	</div>
	<label>Chapter
		<select value={current.chapter ?? ''} onchange={e => update({ ...current, chapter: e.currentTarget.value || undefined })}>
			<option value="">All recipes</option>
			{#each chapters as c}<option value={c.id}>{c.name}</option>{/each}
		</select>
	</label>
	<details open>
		<summary>Nutrition per serving</summary>
		{@render nutrient(0)}
		{@render nutrient(1)}
		<details><summary>More nutrients</summary>
			{@render nutrient(2)}{@render nutrient(3)}{@render nutrient(4)}
		</details>
	</details>
	<label>Total time (minutes)
		<input type="number" min="0" inputmode="numeric" placeholder="Maximum" value={current.minutes}
			oninput={e => update({ ...current, minutes: number(e.currentTarget) })} />
	</label>
	<label>Minimum rating
		<select value={current.stars ?? 0} onchange={e => update({ ...current, stars: Number(e.currentTarget.value) || undefined })}>
			<option value={0}>Any rating</option>
			{#each [1,2,3,4,5] as n}<option value={n}>{'★'.repeat(n)} &amp; up</option>{/each}
		</select>
	</label>
	{#each Object.entries(groups) as [name, choices]}
		{#if choices.length}
			{@const selected = choices.filter(t => current.tags?.includes(t)).length}
			<details>
				<summary>{name}{selected ? ' (' + selected + ')' : ''}</summary>
				<div class="chips">
					{#each choices as tag}
						<button class="chip" class:active={current.tags?.includes(tag)} aria-pressed={!!current.tags?.includes(tag)}
							onclick={() => session.toggle(tag)}>{tag}</button>
					{/each}
				</div>
			</details>
		{/if}
	{/each}
{/snippet}

<div class="tools" class:compact>
	{@render toolbar?.()}
	<button class="btn" aria-expanded={open || !!draft} onclick={show}>Filters{active.length ? ' (' + active.length + ')' : ''}</button>
	{@render controls?.()}
</div>
<div class="chips">
	{#each active as chip}
		<button class="chip active" onclick={() => change(chip.remove)}>{chip.label} ×</button>
	{/each}
	{#if active.length}
		<button class="link-btn" onclick={() => change({})}>Clear filters</button>
		{#if !offline && !applied.chapter}
			<a href="/chapters?new=smart&{filterParams(applied)}">Save as chapter</a>
		{/if}
	{/if}
	{#if !offline && !compact}<a href="/chapters">Chapters</a>{/if}
</div>
<div class:along={open && desktop.current && !compact}>
	{#if open && desktop.current}
		<aside class:compact>
			<div class="row"><span aria-live="polite">{count} matching</span><button class="link-btn" onclick={() => session.close()}>Close</button></div>
			{@render fields()}
		</aside>
	{/if}
	<div class="results">
		<div aria-live="polite" class="muted count">{visible.length} {visible.length === 1 ? 'recipe' : 'recipes'}</div>
		{@render children(visible)}
	</div>
</div>
<dialog bind:this={dialog} aria-label="Recipe filters" onclose={() => session.close()}>
	{#if draft}
		<div class="body">{@render fields()}</div>
		<footer>
			<button class="btn" onclick={() => dialog.close()}>Cancel</button>
			<button class="btn primary" onclick={() => { session.close(true); dialog.close(); }}>Show {count} {count === 1 ? 'recipe' : 'recipes'}</button>
		</footer>
	{/if}
</dialog>

<style>
	.tools, .chips, .row, footer { display: flex; align-items: center; gap: 8px; }
	.tools.compact, .chips { flex-wrap: wrap; }
	.chips .chip { max-width: 100%; white-space: normal; overflow-wrap: anywhere; }
	.tools :global(.toolbar) { flex: 1; min-width: 0; }
	.chips { margin: 8px 0; font-size: .88rem; }
	.chips a { padding: 6px; }
	.row { justify-content: space-between; }
	.count { font-size: .87rem; margin: 12px 0; }
	.along { display: grid; grid-template-columns: 276px minmax(0,1fr); align-items: start; gap: 24px; }
	.results { min-width: 0; }
	aside, dialog { color: var(--text); background: var(--surface); border: 1px solid var(--border); border-radius: 14px; }
	aside { padding: 16px; position: sticky; top: 72px; max-height: calc(100dvh - 88px); overflow: auto; }
	aside.compact { max-height: 45dvh; position: static; }
	details { border-top: 1px solid var(--border); }
	summary { font-weight: 600; cursor: pointer; padding: 13px 0; }
	label, .limits { display: grid; gap: 6px; margin: 10px 0; font-size: .88rem; }
	.limits { grid-template-columns: repeat(2, minmax(0,1fr)); }
	.limits strong { grid-column: 1/-1; }
	input, select { min-width: 0; width: 100%; padding: 9px; border: 1px solid var(--border); border-radius: 8px; color: var(--text); background: var(--bg); font-size: 16px; }
	dialog { padding: 0; inset: 0; width: 100%; height: 100dvh; max-width: none; max-height: none; border: 0; border-radius: 0; }
	dialog[open] { display: flex; flex-direction: column; }
	.body { flex: 1; overflow: auto; overscroll-behavior: contain; padding: calc(18px + env(safe-area-inset-top)) 18px 24px; }
	footer { justify-content: space-between; padding: 14px 18px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); }
</style>
