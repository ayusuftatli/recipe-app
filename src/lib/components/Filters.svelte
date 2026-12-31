<script lang="ts" generics="T extends CardData & { id: string }">
	import { FilterSession } from '$lib/filter-session.svelte';
	import Icon from './Icon.svelte';
	import { getFilterMenu } from '$lib/filter-menu';
	import { tick, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { CATEGORY_GROUPS } from '$lib/categories';
	import { NEEDS_SERVINGS } from '$lib/tags';
	import { chips, filterParams, filtered, nutrients, personal, type Selection, type Chapter } from '$lib/filters';
	import type { CardData } from '$lib/types';

	let { rows, chapters, value, change, toolbar, controls, children, persistent = false, offline = false, compact = false, picker = false, hideSauces = false, tags }:
		{ rows: T[]; chapters: Chapter[]; value: Selection; change: (s: Selection) => void;
			toolbar?: Snippet; controls?: Snippet; children: Snippet<[T[]]>; persistent?: boolean; offline?: boolean; compact?: boolean; picker?: boolean;
			hideSauces?: boolean; tags?: string[] } = $props();
	const menu = getFilterMenu();
	const desktop = new MediaQuery('(min-width: 1024px)');
	const session = new FilterSession(() => value, next => change(next));
	const draft = $derived(session.draft);
	const open = $derived(session.open);
	let dialog: HTMLDialogElement;
	let closeButton = $state<HTMLButtonElement>();
	let trigger: HTMLElement | null;
	$effect(() => {
		if (picker || (persistent && desktop.current) || (compact && !desktop.current)) return;
		menu.control = {
			show,
			get count() { return active.length; },
			get expanded() { return open || !!draft; }
		};
		return () => {
			if (menu.control?.show === show) menu.control = undefined;
		};
	});
	$effect(() => {
		if (!desktop.current && open) session.close();
		if (persistent && desktop.current && draft) dialog.close();
	});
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
	async function show() {
		trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		session.show(desktop.current && !picker);
		await tick();
		if (session.draft) dialog.showModal();
		else if (session.open) closeButton?.focus({ preventScroll: true });
	}
	function closePanel() {
		session.close();
		void tick().then(() => trigger?.focus({ preventScroll: true }));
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
		<h2>Filters</h2>
		<button class="link-btn" disabled={!chips(current, chapters).length} onclick={() => update({})}>Clear all</button>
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
	{#if picker}
		<button class="btn" aria-expanded={!!draft} onclick={show}><Icon name="filters" size={18} /> Filters</button>
	{/if}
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
</div>
<svelte:window onkeydown={e => { if (open && e.key === 'Escape') closePanel(); }} />
{#if persistent || (open && desktop.current)}
	<aside class="filter-rail" class:persistent aria-label="Recipe filters">
		<div class="panel-top">
			<span aria-live="polite">{count} {count === 1 ? 'recipe' : 'recipes'}</span>
			{#if !persistent}
				<button bind:this={closeButton} class="icon-btn" aria-label="Close filters" onclick={closePanel}><Icon name="close" /></button>
			{/if}
		</div>
		<div class="body">{@render fields()}</div>
		{#if !persistent}<footer><button class="btn primary" onclick={closePanel}>Done</button></footer>{/if}
	</aside>
{/if}
<div class="results">
	<div aria-live="polite" class="muted count">{visible.length} {visible.length === 1 ? 'recipe' : 'recipes'}</div>
	{@render children(visible)}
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
	.results { min-width: 0; }
	.chips:empty, .tools:empty { display: none; }
	h2 { font: 28px Georgia, serif; margin: 0; }
	.link-btn:disabled { opacity: .5; cursor: default; }
	aside, dialog { color: var(--text); background: var(--surface); }
	.filter-rail { position: fixed; inset: var(--nav-height) 0 0 auto; z-index: 20; width: var(--filter-width); display: flex; flex-direction: column; border-left: 1px solid var(--border); }
	.panel-top { display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--border); color: var(--muted); padding: 6px 12px 6px 18px; font-size: .9rem; }
	.filter-rail.persistent {
		inset: var(--nav-height) auto 0 0;
		border-left: 0;
		border-right: 1px solid var(--border);
	}
	.persistent .panel-top { order: 1; padding: 14px 20px; border: 0; border-top: 1px solid var(--border); }
	.persistent .body { padding: 28px 20px; }
	@media (width < 1024px) {
		.filter-rail.persistent { display: none; }
	}
	.panel-top button { color: inherit; gap: 6px; }
	.filter-rail footer button { width: 100%; }
	.body .row { margin-bottom: 18px; }
	.body .chip { min-height: 36px; cursor: pointer; }
	.body .chip:hover { border-color: var(--accent); }
	.body summary::marker { color: var(--muted); }
	details { border-top: 1px solid var(--border); }
	summary { font-size: .93rem; font-weight: 600; cursor: pointer; padding: 13px 0; }
	label, .limits { display: grid; gap: 6px; margin: 10px 0; font-size: .88rem; }
	.limits { margin-block: 0 14px; grid-template-columns: repeat(2, minmax(0,1fr)); }
	.limits strong { grid-column: 1/-1; }
	input, select { min-width: 0; width: 100%; padding: 9px; border: 1px solid var(--border); border-radius: 8px; color: var(--text); background: var(--bg); font-size: 16px; }
	dialog { margin: 0 auto 0 0; padding: 0; inset: 0; width: min(100%, 420px); height: 100dvh; max-width: none; max-height: none; border: 0; border-radius: 0; }
	dialog::backdrop { background: rgb(15 33 28 / .38); }
	dialog[open] { display: flex; flex-direction: column; }
	.body { flex: 1; scrollbar-width: thin; overflow: auto; overscroll-behavior: contain; padding: calc(18px + env(safe-area-inset-top)) 18px 24px; }
	footer { justify-content: space-between; padding: 14px 18px calc(14px + env(safe-area-inset-bottom)); border-top: 1px solid var(--border); }
</style>
