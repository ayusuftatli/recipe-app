<script lang="ts">
	import { onMount } from 'svelte';
	import { appOrigin } from '@recipe-box/shared';
	import { sitePermission } from '../../save';

	let address = $state('');
	let connected = $state('');
	let error = $state('');
	let busy = $state(false);
	onMount(() => {
		void browser.storage.local.get('origin').then(({ origin }) => {
			if (typeof origin === 'string') address = origin;
		});
	});

	async function configure(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		error = connected = '';
		try {
			const origin = appOrigin(address);
			const permission = sitePermission(origin);
			if (!await browser.permissions.request(permission)) {
				error = 'Firefox needs permission to send recipes to this site.';
				return;
			}
			const { origin: previous } = await browser.storage.local.get('origin');
			await browser.storage.local.set({ origin });
			connected = address = origin;
			if (typeof previous === 'string' && sitePermission(previous).origins[0] !== permission.origins[0]) {
				await browser.permissions.remove(sitePermission(previous));
			}
		} catch {
			error = 'Enter your HTTPS address without a path, or http://localhost:5173 for development.';
		} finally {
			busy = false;
		}
	}
</script>

<main>
	<header><img src="/icon.png" width="36" height="36" alt="" /> Stirby</header>
	<h1>One-click saving</h1>
	<p>Click the toolbar icon to send the recipe or highlighted text to your cookbook and its assistant. Recipes save immediately.</p>
	<form onsubmit={configure}>
		<label for="site">Stirby address</label>
		<input id="site" type="url" required bind:value={address} placeholder="https://recipes.example.com" />
		<button disabled={busy}>Connect cookbook</button>
	</form>
	{#if error}<p role="alert">{error}</p>{/if}
	{#if connected}
		<p role="status">Ready. Stay signed in to <a href={connected} target="_blank" rel="noreferrer">{new URL(connected).host}</a> in Firefox. Return to your recipe and click the toolbar icon.</p>
	{/if}
	<footer>✓ Saved · = Already saved · ! Hover over the icon for details</footer>
</main>

<style>
	:global(body) { margin: 0; background:#f7f6f2; color:#1f2420; font:15px/1.5 system-ui }
	main { max-width:440px; padding:24px; margin:auto }
	header img { border-radius:28% }
	header { display:flex; align-items:center; gap:10px; font-size:18px; font-weight:650 }
	h1 { font: bold 28px Georgia,serif; margin:24px 0 12px }
	p,footer { color:#59625b }
	label { font-weight:600 }
	button,input { box-sizing:border-box; width:100%; padding:11px; border:0; border-radius:10px; font:inherit }
	input { margin:6px 0 12px; border:1px solid #dcdcd4 }
	button { background:#2f6b3a; color:white; cursor:pointer; font-weight:600 }
	footer { margin-top:20px; font-size:13px }
	[role=status],a { color:#246338 }
	[role=alert] { color:#a62920 }
</style>
