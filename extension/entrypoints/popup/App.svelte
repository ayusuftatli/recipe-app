<script lang="ts">
	import { onMount } from 'svelte';
	import { appOrigin } from '@recipe-box/shared';
	import { inspectTab, openReview } from '../../capture';

	let origin = $state('');
	let address = $state('');
	let settings = $state(false);
	let page = $state<Awaited<ReturnType<typeof inspectTab>>>();
	let error = $state('');
	let busy = $state(false);

	async function load() {
		error = '';
		try {
			const stored = await browser.storage.local.get('origin');
			origin = address = typeof stored.origin === 'string' ? stored.origin : '';
			settings = !origin;
			if (origin) page = await inspectTab();
		} catch (e) {
			error = e instanceof Error ? e.message : 'Could not read this page.';
		}
	}
	onMount(() => { void load(); });

	async function configure(event: SubmitEvent) {
		event.preventDefault();
		try {
			await browser.storage.local.set({ origin: appOrigin(address) });
			await load();
		} catch {
			error = 'Enter your HTTPS address without a path, or http://localhost:5173 for development.';
		}
	}

	async function review(linkOnly = false) {
		if (!page || busy) return;
		busy = true;
		try {
			await openReview(origin, linkOnly ? { url: page.capture.url } : page.capture);
			window.close();
		} catch {
			error = 'Could not open Recipe Box. Check your site address.';
			busy = false;
		}
	}
</script>

<header>
	<img src="/icon.png" width="32" height="32" alt="" />
	<strong>Recipe Box</strong>
	{#if origin}
		<button class="subtle" onclick={() => { settings = !settings; address = origin; error = ''; if (!settings) void load(); }}>
			{settings ? 'Back' : 'Settings'}
		</button>
	{/if}
</header>
{#if settings}
	<form onsubmit={configure}>
		<h1>Connect your cookbook</h1>
		<label for="site">Recipe Box address</label>
		<input id="site" type="url" required bind:value={address} placeholder="https://recipes.example.com" />
		<p>Clips go to this site for review. Sign in there using your usual browser account.</p>
		<button>Save address</button>
	</form>
{:else if page}
	<small>{page.label}{page.count ? ' · ' + page.count + ' ingredients' : ''}</small>
	<h1>{page.title}</h1>
	<p>{new URL(page.capture.url).hostname}</p>
	{#if 'content' in page.capture && page.capture.kind === 'text'}
		<blockquote>{page.capture.content.slice(0, 240)}</blockquote>
	{/if}
	<button disabled={busy} onclick={() => review()}>Review in Recipe Box →</button>
	{#if 'content' in page.capture}
		<button class="subtle" disabled={busy} onclick={() => review(true)}>Send just the link</button>
	{/if}
	<footer>To {new URL(origin).host}</footer>
{:else if !error}
	<p>Looking for a recipe…</p>
{/if}
{#if error}<p role="alert">{error}</p>{/if}

<style>
	:global(body) { margin: 0; width: 320px; background: #f7f6f2; color: #1f2420; font: 14px/1.45 system-ui; overflow-wrap: anywhere }
	:global(#app) { padding: 18px }
	header { display:flex; align-items:center; gap:9px; font-size:17px; padding-bottom:14px; border-bottom:1px solid #dcdcd4; margin-bottom:18px }
	h1 { font: bold 23px/1.2 Georgia,serif; margin: 8px 0 12px }
	p, footer { color:#59625b; margin:8px 0 16px }
	small { color:#2f6b3a; background:#e3f4e5; border-radius:20px; padding:4px 10px; font-weight:650 }
	button,input { box-sizing:border-box; width:100%; padding:11px; border:0; border-radius:10px; font:inherit }
	input { margin-top:5px; border:1px solid #dcdcd4 }
	button { background:#2f6b3a; color:white; cursor:pointer; font-weight:600 }
	button:hover { filter:brightness(.85) }
	.subtle { background:transparent; color:#2f6b3a; font-size:13px }
	header button { margin-left:auto; padding:4px; width:auto }
	blockquote { margin:0 0 16px; padding:10px; background:white; border-radius:10px; max-height:105px; overflow:auto }
	footer { text-align:center; font-size:12px; margin:6px 0 0 }
	[role=alert] { color:#a62920 }
</style>
