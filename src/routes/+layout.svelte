<script lang="ts">
	import '../app.css';
	import { onMount } from 'svelte';
	import { afterNavigate, beforeNavigate } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { collectionHref, selectedTags, toggleTag } from '$lib/collection';
	import Icon from '$lib/components/Icon.svelte';
	import TabBar from '$lib/components/TabBar.svelte';
	import { syncOffline } from '$lib/offline';
	import { OFFLINE_PATH, offlineHref } from '$lib/offline-view';

	let { children } = $props();

	const path = $derived(page.url.pathname);
	const selectedPath = $derived(navigating.to?.url.pathname ?? path);
	const offlinePage = $derived(path === OFFLINE_PATH);
	/** The top-level pages share a tab bar at the bottom of the screen. */
	const TABS = [
		{ route: '/', href: '/', label: 'Recipes', icon: 'book' },
		{ route: '/plan', href: '/plan', label: 'Plan', icon: 'calendar' },
		{ route: '/groceries', href: '/groceries', label: 'Groceries', icon: 'cart' }
	] as const;
	const addRecipe = { href: '/recipes/new', label: 'Add recipe', icon: 'plus' } as const;
	const activeTags = $derived(selectedTags(page.url.searchParams));
	const chapterHref = (tag?: string) => collectionHref({ q: page.url.searchParams.get('q') ?? '', tag: tag ? toggleTag(activeTags, tag) : [] });
	const chapters = $derived((path === '/' ? page.data.tags ?? [] : []) as string[]);
	const split = $derived(page.route.id === '/recipes/[id]' && !page.error && !!page.data.collection);
	const tabbed = $derived(!page.error && TABS.some((t) => t.route === page.route.id));
	let online = $state(true);

	const recipeHref = $derived(`/recipes/${page.params.id}`);
	/** Pages below the list get a back arrow to their parent and say where you are. */
	const sub = $derived.by((): { back: string; backLabel: string; label: string } | null => {
		switch (page.route.id) {
			case '/recipes/new':
				return {
					back: TABS.find((tab) => tab.href === cameFrom)?.href ?? '/',
					backLabel: 'Back',
					label: 'New recipe'
				};
			case '/recipes/[id]':
				return { back: split ? collectionHref(page.data.collection) : '/', backLabel: 'Back to recipes', label: '' };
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
		<aside class="pantry">
			<a href="/" class="wordmark"><Icon name="book" size={25} /> Recipe Box</a>
			<nav aria-label="Main">
				{#each TABS as tab}
					{@const active = selectedPath === tab.href || (tab.href === '/' && selectedPath.startsWith('/recipes/') && selectedPath !== addRecipe.href)}
					<a href={tab.href} aria-current={active ? 'page' : undefined}>
						<Icon name={tab.icon} /> {tab.route === '/plan' ? 'Meal plan' : tab.label}
					</a>
				{/each}
				<a class="add-recipe" href={addRecipe.href} aria-current={selectedPath === addRecipe.href ? 'page' : undefined}>
					<Icon name={addRecipe.icon} /> {addRecipe.label}
				</a>
			</nav>
			{#if chapters.length}
				<nav aria-label="Chapters" class="chapters">
					<div class="eyebrow">Chapters</div>
					<a href={chapterHref()} aria-current={!activeTags.length ? 'true' : undefined}>All</a>
					{#each chapters as tag}
						<a href={chapterHref(tag)} aria-current={activeTags.includes(tag) ? 'true' : undefined}>{tag}</a>
					{/each}
				</nav>
			{/if}
			<a class="settings" href="/settings" aria-current={selectedPath === '/settings' ? 'page' : undefined}><Icon name="settings" /> Settings</a>
		</aside>
	{/if}
	<header class:split class:topLevel={!sub && !offlinePage}>
		{#if sub}
			<a class="icon-btn" href={sub.back} aria-label={sub.backLabel} onclick={goBack}>
				<Icon name="back" size={24} />
				{#if !sub.label}<span class="back-label">Recipes</span>{/if}
			</a>
			<span class="where">{sub.label}</span>
		{:else}
			<!-- Offline, the views live in the hash of one page: an empty hash is its recipe list. -->
			<a class="brand" href={offlinePage ? '#' : '/'}><Icon name="book" size={23} /> Recipe Box</a>
		{/if}
		{#if !offlinePage}
			<nav>
				{#if page.route.id === '/recipes/[id]' && !page.error}
					<a class="btn small" href="{recipeHref}/edit"><Icon name="edit" size={18} /> Edit</a>
				{:else if !sub}
					<a href="/settings" class="icon-btn" aria-label="Settings" title="Settings"><Icon name="settings" size={22} /></a>
				{/if}
			</nav>
		{/if}
	</header>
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

{#if tabbed}
	<TabBar tabs={[
		...TABS.map((t) => ({ ...t, current: selectedPath === t.route })),
		{ ...addRecipe, current: selectedPath === addRecipe.href, action: true }
	]} />
{/if}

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
	.brand {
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

	.pantry, .back-label { display: none; }
	@media (min-width: 1024px) {
		.pantry {
			display: flex;
			flex-direction: column;
			position: fixed;
			inset: 0 auto 0 0;
			width: var(--rail);
			background: #123d39;
			color: #fff7e6;
			padding: 38px 18px 24px;
			overflow-y: auto;
			gap: 34px;
		}
		.pantry a {
			display: flex;
			align-items: center;
			gap: 12px;
			padding: 11px 14px;
			margin-bottom: 4px;
			border-radius: 8px;
			color: inherit;
			text-decoration: none;
			overflow-wrap: anywhere;
		}
		.pantry a:hover { background: #ffffff10; }
		.pantry a[aria-current] { background: #ffffff21; font-weight: 600; }
		.pantry .add-recipe {
			margin-top: 16px;
			color: #421c10;
			background: #ffb79b;
			font-weight: 600;
		}
		.pantry .add-recipe:hover, .pantry .add-recipe[aria-current] { background: #ffd1bf; }
		.pantry .wordmark {
			font: bold italic clamp(23px, 2vw, 29px) Georgia, serif;
			letter-spacing: -0.8px;
			padding: 2px 6px;
		}
		.chapters { font-size: .92rem; }
		.chapters a { padding-block: 8px; }
		.chapters .eyebrow { color: #b7d4ca; margin: 0 14px 14px; }
		.pantry .settings { margin-top: auto; }
		.topLevel { display: none; }
		.split .back-label { display: inline; margin-right: 8px; }
		.pantry + header { padding-inline: var(--gutter); background: var(--bg); }
		main.wide { max-width: 1580px; padding-inline: var(--gutter); }
	}
	@media (width < 1024px) {
		header { background: #123d39; color: #fff7e6; border-bottom: 0; min-height: 60px; }
		header .brand, header .icon-btn { color: inherit; }
		header .brand { display: flex; gap: 10px; align-items: center; font: bold italic 25px Georgia, serif; letter-spacing: -.8px; }
		header .back-label { display: inline; margin-right: 8px; }
		header .where { font: 21px Georgia, serif; }
		header .btn { background: #ffffff14; color: inherit; border-color: #ffffff35; }
	}
</style>
