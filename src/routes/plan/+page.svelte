<script lang="ts">
	import Filters from '$lib/components/Filters.svelte';
	import CardMeta from '$lib/components/CardMeta.svelte';
	import type { Selection } from '$lib/filters';
	import { MediaQuery } from 'svelte/reactivity';
	import { onMount } from 'svelte';
	import { refreshAfterNavigation } from '$lib/refresh';
	import Icon from '$lib/components/Icon.svelte';
	import RecipePicker from '$lib/components/RecipePicker.svelte';
	import RecipeThumb from '$lib/components/RecipeThumb.svelte';
	import ServingsStepper from '$lib/components/ServingsStepper.svelte';
	import { addDays, formatDay, formatWeek, localDay, weekDays, weekStart } from '$lib/dates';

	import { dailyNutrition, formatNutrient, NUTRIENT_KEYS, NUTRIENT_LABELS } from '$lib/nutrition';
	import { Meal } from '$lib/schema';
	import { formatQty, photoUrl } from '$lib/format';
	import { pantryImage } from '$lib/pantry';
	import { stepServings } from '$lib/scaling';
	import type { PlanEntry, RecipeSummary } from '$lib/types';

	let { data } = $props();
	let selection = $state<Selection>({});

	// The user's own calendar day; only the browser knows it.
	let today = $state<string | null>(null);
	onMount(() => {
		today = localDay(new Date());
	});

	const thisWeek = $derived(today ? weekStart(today) : null);
	const week = $derived(data.week ?? thisWeek);
	const days = $derived(week ? weekDays(week) : []);
	const byDay = $derived.by(() => {
		const map = new Map<string, PlanEntry[]>();
		for (const e of data.entries) {
			const list = map.get(e.date);
			if (list) list.push(e);
			else map.set(e.date, [e]);
		}
		return map;
	});

	/** The day a recipe is being picked for. */
	let addingTo = $state<string | null>(null);
	let busy = $state(false);
	let error = $state('');
	let scheduling = $state('');
	let mealDate = $state('');
	let meal = $state('Lunch');
	let confirmation = $state('');
	const batchesById = $derived(new Map(data.batches.map(b => [b.id, b])));
	const available = $derived(data.batches.filter(b => b.remaining > 0));

	async function schedule(batch: (typeof data.batches)[number]) {
		const date = mealDate;
		const servings = Math.min(1, batch.remaining);
		if (await send('/api/plan', 'POST', {
			date, meal, servings, batch_id: batch.id, recipe_id: batch.recipe_id
		})) {
			confirmation = `${meal} added for ${formatDay(date)} · ${batch.title}`;
			mealDate = addDays(date, 1);
		}
	}

	async function send(path: string, method: 'POST' | 'PATCH' | 'DELETE', body?: unknown): Promise<boolean> {
		busy = true;
		confirmation = '';
		error = '';
		try {
			const res = await fetch(path, {
				method,
				headers: body === undefined ? undefined : { 'content-type': 'application/json' },
				body: body === undefined ? undefined : JSON.stringify(body)
			});
			if (res.status === 409) throw new Error((await res.json()).message);
			if (!res.ok) throw new Error(`The plan could not be changed (${res.status}).`);
			await refreshAfterNavigation();
			return true;
		} catch (e) {
			error = e instanceof TypeError ? 'Network error. Are you online?' : e instanceof Error ? e.message : 'The plan could not be changed.';
			return false;
		} finally {
			busy = false;
		}
	}

	async function add(recipe: RecipeSummary) {
		if (!addingTo) return;
		if (await send('/api/plan', 'POST', { date: addingTo, recipe_id: recipe.id })) addingTo = null;
	}

	function step(entry: PlanEntry, delta: 1 | -1) {
		const shown = entry.servings ?? entry.recipe_servings;
		const next = shown === null ? null : stepServings(shown, delta);
		if (next !== null) void send(`/api/plan/${entry.id}`, 'PATCH', { servings: next });
	}

	function move(entry: PlanEntry, e: Event) {
		options = null;
		const date = (e.currentTarget as HTMLSelectElement).value;
		if (date !== entry.date) void send(`/api/plan/${entry.id}`, 'PATCH', { date });
	}

	let options = $state<string | null>(null);
	let trigger: HTMLButtonElement | null = null;

	function dismiss(event: Event) {
		if (options && event.target instanceof Element && !event.target.closest('.meal-actions')) options = null;
	}

	function escape(event: KeyboardEvent) {
		if (event.key === 'Escape' && options) {
			options = null;
			trigger?.focus();
		}
	}

	const desktop = new MediaQuery('(min-width: 1024px)');
	let includeSauces = $state(false);
	let library = $state<RecipeSummary[]>([]);
	let selected = $state<RecipeSummary | null>(null);
	let dragged = $state<PlanEntry | RecipeSummary | null>(null);
	let over = $state('');

	$effect(() => {
		if (!desktop.current) {
			selected = null;
			options = null;
		}
	});
	onMount(() => {
		const controller = new AbortController();
		fetch('/api/recipes', { signal: controller.signal })
			.then(async (res) => {
				if (res.ok) library = await res.json();
			})
			.catch(() => { /* The per-day picker remains available. */ });
		return () => controller.abort();
	});

	function drag(event: DragEvent, item: PlanEntry | RecipeSummary) {
		if (busy || !event.dataTransfer) return event.preventDefault();
		dragged = item;
		event.dataTransfer.effectAllowed = 'date' in item ? 'move' : 'copy';
		event.dataTransfer.setData('text/plain', item.title);
	}

	function clearDrag() {
		dragged = null;
		over = '';
	}

	async function place(day: string, item: PlanEntry | RecipeSummary | null) {
		clearDrag();
		if (busy) return;
		if (!item) {
			error = '';
			addingTo = day;
		} else if ('date' in item) {
			if (item.date !== day) await send(`/api/plan/${item.id}`, 'PATCH', { date: day });
		} else if (await send('/api/plan', 'POST', { date: day, recipe_id: item.id })) {
			selected = null;
		}
	}
</script>

<svelte:window onpointerdown={dismiss} onfocusin={dismiss} onkeydown={escape} />

<svelte:head><title>Meal plan · Recipe Box</title></svelte:head>

{#snippet addButton(day: string)}
	<button type="button" class="btn small add" disabled={busy} onclick={() => place(day, selected)} aria-label="Add a recipe to {formatDay(day, 'long')}">
		<Icon name="plus" size={18} /> Add
	</button>
{/snippet}

{#snippet moveSelect(entry: PlanEntry)}
	<select value={entry.date} disabled={busy} onchange={(e) => move(entry, e)} aria-label="Move {entry.title} to another day">
		{#each days as d (d)}
			<option value={d}>{formatDay(d)}</option>
		{/each}
		<option value={addDays(entry.date, 7)}>A week later</option>
	</select>
{/snippet}

<h1 class="sr-only">Meal plan</h1>

{#if week}
	<div class="week">
		<a class="icon-btn" href="/plan?week={addDays(week, -7)}" aria-label="Previous week" data-sveltekit-noscroll><Icon name="back" size={24} /></a>
		<div class="range">
			<div class="dates">{formatWeek(week)}</div>
			{#if thisWeek && week !== thisWeek}
				<a class="link-btn" href="/plan">Back to this week</a>
			{:else if thisWeek}
				<div class="muted now">This week</div>
			{/if}
		</div>
		<a class="icon-btn" href="/plan?week={addDays(week, 7)}" aria-label="Next week" data-sveltekit-noscroll><Icon name="next" size={24} /></a>
	</div>

	{#if error && !addingTo}<p class="error" role="alert">{error}</p>{/if}

	{#if available.length}
		<section class="batches card">
			<h2>Available portions</h2>
			{#each available as batch (batch.id)}
				<div class="batch">
					<div>
						<strong>{batch.title}</strong>
						<div class="muted">Cook {formatDay(batch.date)} · {formatQty(batch.remaining)} of {batch.servings} left</div>
					</div>
					<button class="btn small" disabled={busy} aria-expanded={scheduling === batch.id}
						onclick={() => {
							scheduling = scheduling === batch.id ? '' : batch.id;
							mealDate = week && week > batch.date ? week : addDays(batch.date, 1);
							confirmation = '';
						}}>{scheduling === batch.id ? 'Done' : 'Schedule'}</button>
				</div>
				{#if scheduling === batch.id}
					<form onsubmit={e => { e.preventDefault(); void schedule(batch); }}>
						<label>Eat on<input type="date" min={batch.date} required bind:value={mealDate} disabled={busy} /></label>
						<label>Meal<select bind:value={meal} disabled={busy}>
							{#each Meal.options as name}<option>{name}</option>{/each}
						</select></label>
						<button class="btn primary" disabled={busy}>Add {formatQty(Math.min(1, batch.remaining))} serving</button>
					</form>
				{/if}
			{/each}
		</section>
	{:else if data.entries.some(e => !e.is_batch && !e.batch_id && e.recipe_servings && days.includes(e.date))}
		<p class="muted">Cooking for several days? Choose <strong>••• → Cook as a batch</strong> on a meal.</p>
	{/if}
	{#if confirmation}<p role="status">{confirmation}</p>{/if}

	<ul class="days">
		{#each days as day (day)}
			{@const entries = byDay.get(day) ?? []}
			<li class="card day"
				class:target={over === day}
				ondragover={(e) => {
					if (!dragged || busy) return;
					e.preventDefault();
					over = day;
				}}
				ondragleave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) over = ''; }}
				ondrop={(e) => {
					if (!dragged) return;
					e.preventDefault();
					void place(day, dragged);
				}}
				class:today={day === today} class:past={today !== null && day < today}
			>
				<div class="head">
					{#if desktop.current}
						<h2 aria-label={formatDay(day, 'long')}>
							<b>{Number(day.slice(-2))}</b>
							{new Date(day).toLocaleDateString(undefined, { weekday: 'short', timeZone: 'UTC' })}
						</h2>
					{:else}
						<h2>{formatDay(day, 'long')}</h2>
					{/if}
					{#if day === today}<span class="badge">Today</span>{/if}
					{#if !desktop.current}{@render addButton(day)}{/if}
				</div>
				{#if entries.length > 0}
					<ul class="entries">
						{#each entries as entry (entry.id)}
							{@const shown = entry.servings ?? entry.recipe_servings}
							{@const source = entry.batch_id && batchesById.get(entry.batch_id)}
							<li>
								<a class="recipe" href="/recipes/{entry.recipe_id}" draggable={desktop.current ? !busy : undefined}
									ondragstart={(e) => drag(e, entry)} ondragend={clearDrag}>
									<img class="cover" src={entry.photo_path ? photoUrl(entry.photo_path, desktop.current ? 'full' : 'thumb') : pantryImage(entry.title)}
										alt="" loading="lazy" draggable="false" />
									<span class="title">
										{#if entry.is_batch}<small>Cook batch</small>
										{:else if entry.batch_id}<small>{entry.meal ?? 'Meal'} · {source ? formatDay(source.date) + ' batch' : 'from batch'}</small>
										{:else if entry.meal}<small>{entry.meal}</small>{/if}
										{entry.title}
									</span>
								</a>
								<div class="meal-actions">
									<button type="button" class="more" aria-label="Options for {entry.title}"
										aria-expanded={options === entry.id} disabled={busy}
										onclick={(e) => {
											trigger = e.currentTarget;
											options = options === entry.id ? null : entry.id;
										}}>•••</button>
									{#if options === entry.id}
										<div class="popover">
											{#if !entry.batch_id && (entry.recipe_servings || entry.is_batch)}
												<button class="link-btn" disabled={busy} onclick={() => {
													options = null;
													void send(`/api/plan/${entry.id}`, 'PATCH', { is_batch: !entry.is_batch });
												}}>{entry.is_batch ? 'Make a regular meal' : 'Cook as a batch'}</button>
											{/if}
											{#if entry.batch_id}
												<label>Meal<select value={entry.meal} disabled={busy}
													onchange={e => send(`/api/plan/${entry.id}`, 'PATCH', { meal: e.currentTarget.value })}>
													{#each Meal.options as name}<option>{name}</option>{/each}
												</select></label>
											{/if}
											<label>Move to
												{@render moveSelect(entry)}
											</label>
											<button class="remove" type="button" disabled={busy} onclick={() => {
												options = null;
												void send(`/api/plan/${entry.id}`, 'DELETE');
											}}><Icon name="trash" size={16} /> Remove</button>
										</div>
									{/if}
								</div>
								<div class="controls">
									{#if shown !== null}
										<ServingsStepper servings={shown} onStep={(d) => step(entry, d)} small disabled={busy} />
									{:else}
										<span class="muted written">As written</span>
									{/if}
								</div>
								{#if entry.is_batch}
									<div class="shopped muted">{formatQty(batchesById.get(entry.id)?.remaining ?? 0)} left to schedule</div>
								{/if}
								{#if entry.shopped && !entry.batch_id}
									<div class="shopped muted">
										<Icon name="check" size={16} /> Shopped for
										<button type="button" class="link-btn" disabled={busy} onclick={() => send(`/api/plan/${entry.id}`, 'PATCH', { shopped: false })}>
											Put back on the grocery list
										</button>
									</div>
								{/if}
							</li>
						{/each}
					</ul>
					{@const nutrition = dailyNutrition(entries)}
					{#if nutrition.totals}
						<details class="nutrition">
							<summary>{formatNutrient('kcal', nutrition.totals.kcal)} kcal{nutrition.partial ? ' (partial)' : ''}</summary>
							{#each NUTRIENT_KEYS.slice(1) as key}
								<div>{NUTRIENT_LABELS[key]} <b>{formatNutrient(key, nutrition.totals[key])}</b></div>
							{/each}
						</details>
					{:else if nutrition.partial}
						<div class="nutrition muted">Nutrition unavailable</div>
					{/if}
				{/if}
				{#if desktop.current}{@render addButton(day)}{/if}
			</li>
		{/each}
	</ul>
{/if}

{#if desktop.current && library.length}
	<h2>Choose a recipe</h2>
	<p class="muted" aria-live="polite">
		{selected ? `Select Add on a day for ${selected.title}.` : 'Drag a recipe onto a day, or select it and choose Add.'}
	</p>
	{#if library.some((r) => r.tags.includes('sauce'))}
		<button class="chip" class:active={includeSauces} aria-pressed={includeSauces}
			onclick={() => { includeSauces = !includeSauces; if (selected?.tags.includes('sauce')) selected = null; }}>Include sauces</button>
	{/if}
{/if}
<div class="recipe-options">
	<Filters persistent rows={library} chapters={data.chapters} value={selection} change={s => { selection = s; selected = null; }} hideSauces={!includeSauces}>
		{#snippet children(rows)}
			<div class="library">
				{#each rows as recipe (recipe.id)}
					<button type="button" disabled={busy} draggable={!busy} aria-pressed={selected?.id === recipe.id}
						ondragstart={(e) => drag(e, recipe)} ondragend={clearDrag}
						onclick={() => (selected = selected?.id === recipe.id ? null : recipe)}>
						<RecipeThumb title={recipe.title} photo={recipe.photo_path} />
						<span>{recipe.title}<CardMeta {recipe} /></span>
					</button>
				{/each}
			</div>
		{/snippet}
	</Filters>
</div>

{#if addingTo}
	<RecipePicker chapters={data.chapters} bind:selection title="Add to {formatDay(addingTo, 'long')}" onPick={add} onClose={() => (addingTo = null)} {busy} {error} />
{/if}

<style>
	.batches { padding: 14px 18px; margin-bottom: 20px; }
	.batches h2 { font: 21px Georgia, serif; margin: 0 0 6px; }
	.batch, .batches form { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
	.batch { justify-content: space-between; overflow-wrap: anywhere; }
	.batch .muted, .batches label { font-size: .85rem; }
	.batches form { flex-wrap: wrap; align-items: flex-end; }
	.batches input, .batches select { display: block; min-height: 44px; margin-top: 4px; }
	.title small { display: block; font: 600 .78rem/1.4 system-ui; color: var(--accent); margin-bottom: 3px; }
	.nutrition { font-size: .8rem; margin-top: 6px; }
	.nutrition summary { cursor: pointer; color: var(--accent); }
	.nutrition div { display: flex; justify-content: space-between; gap: 4px; }

	@media (width < 1024px) {
		.recipe-options { display: none; }
	}
	.week {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		margin: 8px -8px 4px;
	}
	.week .icon-btn {
		color: var(--text);
	}
	.range {
		text-align: center;
		line-height: 1.25;
	}
	.dates {
		font-size: 1.2rem;
		font-weight: 700;
	}
	.range .link-btn {
		min-height: 0;
	}
	.now {
		font-size: 0.9rem;
	}
	.days {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 10px;
	}
	.day {
		padding: 8px 12px;
	}
	.day.today {
		border-color: var(--accent);
		box-shadow: inset 0 0 0 1px var(--accent);
	}
	.day.past h2 {
		color: var(--muted);
	}
	.head {
		display: flex;
		align-items: center;
		gap: 8px;
		min-height: 44px;
	}
	.head h2 {
		margin: 0;
		font-size: 1.05rem;
	}
	.add {
		margin-left: auto;
	}
	.entries {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.recipe { display: flex; min-width: 0; color: var(--text); text-decoration: none; }
	.title { min-width: 0; overflow-wrap: anywhere; }
	.controls { display: flex; align-items: center; }
	.meal-actions { position: absolute; top: 5px; right: 5px; }
	.more {
		display: grid;
		place-items: center;
		background: #141815d9;
		color: #fff7e6;
		border: none;
		border-radius: 50%;
		width: 29px;
		height: 29px;
		padding: 0;
		font-size: 13px;
		cursor: pointer;
	}
	.more:hover, .more[aria-expanded=true] { background: #101210; }
	.day:has(.popover), .entries li:has(.popover) { z-index: 4; }
	.popover {
		position: absolute;
		right: 0;
		top: 34px;
		z-index: 1;
		width: 174px;
		padding: 12px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 12px;
		box-shadow: var(--shadow);
	}
	.popover select { margin-top: 5px; min-height: 36px; }
	.remove {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px 0 0;
		border: 0;
		background: transparent;
		cursor: pointer;
		color: var(--danger);
		font-size: .9rem;
	}
	.shopped {
		grid-column: 1 / -1;
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 6px;
		font-size: 0.9rem;
	}
	.shopped .link-btn {
		margin-left: auto;
	}
	@media (width < 1024px) {
		.week { margin: 0 0 20px; padding: 5px; background: var(--surface); border-radius: 14px; border: 1px solid var(--border); }
		.dates { font: 21px Georgia, serif; }
		.now { font-size: .78rem; }
		.days { gap: 20px; }
		.day, .day.today { border: none; padding: 0; background: transparent; box-shadow: none; }
		.head h2 { font: 21px Georgia, serif; }
		.head { border-bottom: 1px solid var(--border); padding-bottom: 4px; }
		.today .head { border-color: var(--accent); }
		.today .badge { color: var(--accent); background: var(--accent-soft); }
		.add { border: none; background: transparent; min-height: 44px; padding-inline: 5px; color: var(--accent); }
		.entries { display: grid; gap: 10px; margin-top: 12px; }
		.entries li {
			--photo: clamp(80px, 24vw, 110px);
			position: relative;
			padding: 10px;
			background: var(--surface);
			border: 1px solid var(--border);
			border-radius: 16px;
			min-height: calc(var(--photo) + 22px);
			display: flex;
			flex-direction: column;
			justify-content: center;
			gap: 5px;
		}
		.recipe, .controls { margin-left: calc(var(--photo) + 14px); }
		.cover { position: absolute; left: 10px; top: 10px; width: var(--photo); height: var(--photo); border-radius: 10px; object-fit: cover; }
		.title { padding-right: 32px; font: 19px/1.16 Georgia, serif; letter-spacing: -.025em; }
		.controls :global(.stepper .servings) { font-size: .82rem; font-weight: 500; color: var(--muted); }
		.controls :global(.stepper .round) { background: var(--bg); width: 40px; height: 40px; }
		.controls :global(.stepper) { gap: 1px; }
		.meal-actions { right: 0; top: 0; }
		.more { background: transparent; color: var(--muted); width: 44px; height: 44px; }
		.more:hover, .more[aria-expanded=true] { background: var(--accent-soft); }
		.popover { top: 42px; right: 4px; }
		.popover select, .remove { min-height: 44px; font-size: 16px; }
		.shopped { margin-top: 8px; margin-left: calc(var(--photo) + 14px); }
		.written { font-size: .85rem; }
	}
	@media (width < 360px) {
		.entries li { --photo: 68px; }
		.title { font-size: 17px; }
		.head h2 { font-size: 18px; }
		.head { flex-wrap: wrap; gap: 4px; }
		.controls :global(.stepper .servings) { white-space: normal; overflow-wrap: anywhere; }
	}

	@media (min-width: 1024px) {
		.week { margin-bottom: 20px; }
		.dates { font: normal 26px Georgia, serif; }
		.days { grid-template-columns: repeat(7, minmax(0, 1fr)); gap: clamp(5px, .7vw, 14px); }
		.day {
			display: flex;
			flex-direction: column;
			gap: 10px;
			min-height: 180px;
			padding: 0;
			background: transparent;
			border: none;
			box-shadow: none;
			container-type: inline-size;
		}
		.day.today { box-shadow: none; }
		.day.target { background: var(--accent-soft); outline: 2px dashed var(--accent); }
		.head {
			border-bottom: 1px solid var(--border);
			padding-bottom: 10px;
			justify-content: space-between;
			gap: 2px;
		}
		.head h2 { display: flex; align-items: center; gap: 5px; font-size: .82rem; font-weight: 500; }
		.head b {
			display: grid;
			place-items: center;
			width: 30px;
			height: 30px;
			border-radius: 50%;
			font: normal 20px Georgia, serif;
		}
		.today .head { border-color: var(--accent); }
		.today b { background: var(--accent); color: var(--accent-text); }
		.head .badge { background: transparent; padding: 0; color: var(--accent); }
		.add { margin: 0; background: transparent; border-style: dashed; color: var(--muted); font-size: .82rem; }
		.add:hover { color: var(--accent); border-color: var(--accent); }
		.entries { display: grid; gap: 10px; grid-template-columns: minmax(0, 1fr); }
		.entries li {
			display: flex;
			flex-direction: column;
			align-items: stretch;
			position: relative;
			padding: 0 0 6px;
			gap: 6px;
			border: 0;
			border-radius: 12px;
			background: light-dark(#fff, #2c302b);
			box-shadow: 0 1px 4px #00000012, 0 0 0 1px light-dark(#332e2114, #ffffff08);
		}
		.recipe { flex-direction: column; align-items: stretch; gap: 9px; cursor: grab; }
		.recipe:hover { color: var(--accent); }
		.cover {
			width: 100%;
			height: 68px;
			object-fit: cover;
			border-radius: 12px 12px 0 0;
			pointer-events: none;
		}
		.title { padding-inline: 10px; font: normal 16px/1.2 Georgia, serif; }
		.day:first-child .popover { left: -50px; right: auto; }
		.controls { justify-content: center; padding-inline: 4px; }
		.written, .shopped { font-size: .8rem; padding: 5px 8px; }
		.shopped { overflow-wrap: anywhere; }
		.controls :global(.stepper) { width: 100%; justify-content: space-between; gap: 0; }
		.controls :global(.stepper .servings) {
			font-size: .78rem;
			font-weight: 500;
			padding: 0;
			color: var(--muted);
			white-space: normal;
			overflow-wrap: anywhere;
			min-width: 0;
		}
		.controls :global(.stepper .round) {
			flex: none;
			border: 0;
			background: transparent;
			width: 28px;
			height: 30px;
		}
		.controls :global(.stepper .round:hover) { background: var(--accent-soft); }
		@container (max-width: 126px) {
			.head .badge { display: none; }
			.title { font-size: 15px; padding-inline: 7px; }
			.controls { padding-inline: 0; }
			.controls :global(.stepper .round) { width: 24px; }
			.controls :global(.stepper .servings) { font-size: .72rem; text-wrap: balance; }
		}
		.library { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); }
		.library button {
			display: flex;
			align-items: center;
			gap: 12px;
			padding: 10px;
			font: normal 18px Georgia, serif;
			text-align: left;
			overflow-wrap: anywhere;
			background: var(--surface);
			border: 1px solid var(--border);
			border-radius: 12px;
			cursor: grab;
		}
		.library button[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); }
		.library button:hover { border-color: var(--accent); }
		.library :global(.thumb) { pointer-events: none; }
	}
</style>
