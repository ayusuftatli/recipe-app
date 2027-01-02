<script lang="ts">
	import '../app.css';
	import { setFilterMenu, type FilterControl } from '$lib/filter-menu';
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { browseHref, readSelection } from '$lib/filters';
	import Icon from '$lib/components/Icon.svelte';
	import { syncOffline } from '$lib/offline';
	import { OFFLINE_PATH, offlineHref } from '$lib/offline-view';

	let { children } = $props();
	const menu = $state<{ control?: FilterControl }>({});
	setFilterMenu(menu);

	const path = $derived(page.url.pathname);
	const selectedPath = $derived(navigating.to?.url.pathname ?? path);
	const offlinePage = $derived(path === OFFLINE_PATH);
	const TABS = [
		{ route: '/', href: '/', label: 'Cookbook', icon: 'book' },
		{ route: '/chapters', href: '/chapters', label: 'Chapters', icon: 'chapters' },
		{ route: '/plan', href: '/plan', label: 'Meal plan', icon: 'calendar' },
		{ route: '/groceries', href: '/groceries', label: 'Grocery list', icon: 'cart' }
	] as const;
	const addRecipe = { href: '/recipes/new', label: 'Add recipe', icon: 'plus' } as const;
	const chapters = $derived(page.data.chapters ?? []);
	const selection = $derived(page.state.selection ?? readSelection(page.url.searchParams));
	const split = $derived(page.route.id === '/recipes/[id]' && !page.error && !!page.data.collection);
	let shortcuts = $state<HTMLDivElement>();
	let online = $state(true);

	const recipeHref = $derived(`/recipes/${page.params.id}`);
	/** Pages below the list get a back arrow to their parent and say where you are. */
	const sub = $derived.by((): { back: string; backLabel: string; label: string } | null => {
		switch (page.route.id) {
			case '/chapters':
				return page.url.searchParams.has('new') ? { back: '/chapters', backLabel: 'All chapters', label: 'Chapters' } : null;
			case '/recipes/new':
				return {
					back: TABS.find((tab) => tab.href === cameFrom)?.href ?? '/',
					backLabel: 'Back',
					label: 'New recipe'
				};
			case '/recipes/[id]':
				return { back: split ? browseHref(page.data.collection.q, selection) : '/', backLabel: 'Back to recipes', label: '' };
			case '/recipes/[id]/edit':
				return { back: recipeHref, backLabel: 'Back to the recipe', label: 'Edit recipe' };
			case '/recipes/[id]/history':
				return { back: recipeHref, backLabel: 'Back to the recipe', label: 'Version history' };
			case '/recipes/[id]/v/[n]':
				return { back: `${recipeHref}/history`, backLabel: 'Back to the history', label: `Version ${page.params.n}` };
			case '/settings':
				return { back: '/', backLabel: 'Back to recipes', label: 'Settings' };
			default:
				return null;
		}
	});

	/** The page we just came from by following a link, so it is the previous history entry. */
	let cameFrom = $state<string | null>(null);

	onMount(() => {
		const update = () => (online = navigator.onLine);
		// Back in range: send the grocery ticks made meanwhile and refresh the copy on this device.
		const reconnected = () => {
			update();
			if (path !== '/login') syncOffline().catch(() => {});
		};
		update();
		window.addEventListener('online', reconnected);
		window.addEventListener('offline', update);
		return () => {
			window.removeEventListener('online', reconnected);
			window.removeEventListener('offline', update);
		};
	});

	// Every page shown while online refreshes the copy kept on this device for
	// offline use, so it also reflects a login or an edit made a moment ago.
	afterNavigate((nav) => {
		shortcuts?.hidePopover?.();
		cameFrom = nav.from && nav.type !== 'popstate' && nav.type !== 'enter' ? nav.from.url.pathname : null;
		if (navigator.onLine && path !== '/login' && !offlinePage) syncOffline().catch(() => {});
	});

	// Pages need the server; without a connection, show the offline copy instead.
	beforeNavigate((nav) => {
		if (navigator.onLine || nav.willUnload || !nav.to || nav.to.url.pathname === OFFLINE_PATH) return;
		nav.cancel();
		location.href = offlineHref(nav.to.url.pathname);
	});

	// Going back in history, rather than to a fresh copy of the parent, keeps its search and scroll position.
	function goBack(e: MouseEvent) {
		if (!sub || cameFrom !== sub.back || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
		e.preventDefault();
		history.back();
	}
</script>

{#if path !== '/login'}
	{#if !offlinePage}
		<div class="pantry" class:secondary={!!sub}>
			<a href="/" class="wordmark"><img src="/icon-192.png" width="36" height="36" alt="" /> Stirby</a>
			<nav class="section-tabs" aria-label="Main">
				{#each TABS as tab}
					{@const active = selectedPath === tab.href || (tab.href === '/' && selectedPath.startsWith('/recipes/') && selectedPath !== addRecipe.href)}
					<a href={tab.href} aria-current={active ? 'page' : undefined}>
						<Icon name={tab.icon} size={18} /> {tab.label}
					</a>
					{#if tab.route === '/chapters' && chapters.length}
						<button class="shortcuts" popovertarget="chapter-links" aria-label="Chapter shortcuts"><Icon name="down" size={16} /></button>
						<div popover="auto" id="chapter-links" bind:this={shortcuts}>
							<div class="eyebrow">Quick access</div>
							{#each chapters.slice(0, 5) as chapter}
								<a href={browseHref('', { chapter: chapter.id })} aria-current={selection.chapter === chapter.id ? 'true' : undefined}>{chapter.name}</a>
							{/each}
							<a href="/chapters?new=manual"><Icon name="plus" size={16} /> New chapter</a>
						</div>
					{/if}
				{/each}
			</nav>
			<div class="actions">
				<a class="add-recipe" href={addRecipe.href} aria-label={addRecipe.label} aria-current={selectedPath === addRecipe.href ? 'page' : undefined}>
					<Icon name="plus" size={19} /><span>Add recipe</span>
				</a>
				<a href="/settings" aria-label="Settings" title="Settings" aria-current={selectedPath === '/settings' ? 'page' : undefined}><Icon name="settings" /></a>
				{#if menu.control}
					<button class="filter-toggle" aria-expanded={menu.control.expanded} onclick={menu.control.show}>
						<Icon name="filters" size={18} /> Filters
						{#if menu.control.count}<span>{menu.control.count}</span>{/if}
					</button>
				{/if}
			</div>
		</div>
	{/if}
	{#if sub || offlinePage}
		<header class:split>
			{#if sub}
				<a class="icon-btn" href={sub.back} aria-label={sub.backLabel} onclick={goBack}>
					<Icon name="back" size={24} />
					{#if !sub.label}<span class="back-label">Recipes</span>{/if}
				</a>
				<span class="where">{sub.label}</span>
			{:else}
				<!-- Offline, the views live in the hash of one page: an empty hash is its recipe list. -->
				<a class="brand" href={offlinePage ? '#' : '/'}><img src="/icon-192.png" width="36" height="36" alt="" /> Stirby</a>
			{/if}
			{#if !offlinePage}
				<nav>
					{#if page.route.id === '/recipes/[id]' && !page.error}
						<a class="btn small" href="{recipeHref}/edit"><Icon name="edit" size={18} /> Edit</a>
					{/if}
				</nav>
			{/if}
		</header>
	{/if}
	{#if offlinePage || !online}
		<p class="offline-banner" role="status">
			Offline: read-only
			{#if !offlinePage}
				· <a href={offlineHref(path)}>Open saved recipes</a>
			{:else if online}
				· <a href="/" data-sveltekit-reload>Back online? Open the app</a>
			{/if}
		</p>
	{/if}
{/if}

<main class:split class:wide={path === '/' || path === '/plan' || page.route.id === '/recipes/[id]'}>
	{@render children()}
</main>

<style>
	header {
		position: sticky;
		top: 0;
		z-index: 10;
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 56px;
		/* Lines up with the page column on wide screens. */
		padding: 6px max(8px, calc(50% - 372px));
		padding-top: calc(6px + env(safe-area-inset-top));
		background: var(--surface);
		border-bottom: 1px solid var(--border);
	}
	.offline-banner {
		margin: 0;
		padding: 6px 16px;
		background: var(--warn-bg);
		border-bottom: 1px solid var(--warn-border);
		font-size: 0.9rem;
		text-align: center;
	}
	.wordmark img, .brand img { border-radius: 28%; }
	.brand {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		padding-left: 8px;
		font-weight: 700;
		font-size: 1.2rem;
		text-decoration: none;
		color: var(--text);
	}
	.where {
		min-width: 0;
		font-weight: 700;
		font-size: 1.05rem;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	header .icon-btn {
		color: var(--text);
	}
	header nav {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-left: auto;
		padding-right: 4px;
	}


	.pantry, .pantry nav, .actions, .pantry a, .pantry button {
		display: flex;
		align-items: center;
	}
	.pantry {
		position: sticky;
		top: 0;
		z-index: 22;
		height: var(--nav-height);
		padding-inline: max(var(--gutter), calc((100% - 1580px) / 2 + var(--gutter)));
		gap: clamp(16px, 3vw, 56px);
		background: var(--nav-bg);
		color: #fff7e6;
	}
	.pantry nav, .actions { gap: 4px; }
	.actions { margin-left: auto; gap: 10px; }
	.pantry a, .pantry button {
		gap: 7px;
		min-height: 42px;
		padding: 8px 12px;
		color: inherit;
		font-size: .94rem;
		text-decoration: none;
		white-space: nowrap;
		border: 0;
		background: transparent;
		border-radius: 9px;
		cursor: pointer;
	}
	.pantry a:hover, .pantry button:hover { background: #ffffff14; }
	.pantry [aria-current], .pantry button[aria-expanded=true] { background: #ffffff24; }
	.pantry .wordmark { font: bold italic 26px Georgia, serif; letter-spacing: -.8px; padding-inline: 0; gap: 10px; }
	.pantry .add-recipe { background: #ffb79b; color: #421c10; font-weight: 600; }
	.pantry .add-recipe:hover { background: #ffd1bf; }
	.pantry .filter-toggle { border: 1px solid #ffffff50; }
	.filter-toggle span { border-radius: 30px; padding: 1px 6px; font-size: .76rem; background: #ffb79b; color: #421c10; }
	.pantry .shortcuts { anchor-name: --chapter-button; padding-inline: 6px; margin-left: -10px; }
	#chapter-links {
		position: fixed;
		inset: var(--nav-height) auto auto 30%;
		position-anchor: --chapter-button;
		left: anchor(left);
		translate: -45% 0;
		margin: 0;
		width: 244px;
		padding: 14px;
		background: var(--surface);
		color: var(--text);
		border: 1px solid var(--border);
		border-radius: 14px;
		box-shadow: var(--shadow);
	}
	#chapter-links .eyebrow { margin: 4px 12px 8px; }
	#chapter-links a { white-space: normal; overflow-wrap: anywhere; }
	#chapter-links a:hover, #chapter-links a[aria-current] { background: var(--accent-soft); }
	.back-label { display: none; }
	@media (min-width: 1024px) {
		.split .back-label { display: inline; margin-right: 8px; }
		.pantry + header { top: var(--nav-height); padding-inline: var(--gutter); background: var(--bg); }
		main.wide { max-width: 1580px; padding-inline: var(--gutter); }
	}
	@media (1024px <= width < 1160px) {
		.pantry { gap: 18px; }
		.pantry a, .pantry button { padding-inline: 8px; }
		.pantry nav > a :global(svg) { display: none; }
	}
	@media (width < 1024px) {
		.pantry.secondary { display: none; }
		.pantry { height: auto; gap: 0; padding: calc(8px + env(safe-area-inset-top)) 14px 6px; }
		.pantry .wordmark { font-size: 23px; }
		.actions { gap: 4px; }
		.actions a, .actions button { padding-inline: 9px; }
		.pantry nav > a {
			flex: 1;
			flex-direction: column;
			justify-content: center;
			height: 50px;
			padding: 0;
			gap: 3px;
			font-size: .73rem;
			font-weight: 600;
		}
		.pantry nav > a :global(svg) { width: 21px; height: 21px; }
		.pantry nav > a[aria-current] { color: #ffb79b; }
		.pantry .shortcuts, .add-recipe span { display: none; }
		header { background: var(--nav-bg); color: #fff7e6; border-bottom: 0; min-height: 60px; }
		header .brand, header .icon-btn { color: inherit; }
		header .brand { display: flex; gap: 10px; align-items: center; font: bold italic 25px Georgia, serif; letter-spacing: -.8px; }
		header .back-label { display: inline; margin-right: 8px; }
		header .where { font: 21px Georgia, serif; }
		header .btn { background: #ffffff14; color: inherit; border-color: #ffffff35; }
	}
	@media (width < 560px) {
		.wordmark img { width: 30px; height: 30px; }
		.pantry .wordmark { font-size: 21px; gap: 5px; }
	}
	@media (width < 390px) {
		.pantry { padding-inline: 8px; }
		.filter-toggle :global(svg) { display: none; }
		.actions a, .actions button { padding-inline: 7px; }
	}
</style>
