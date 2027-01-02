<script lang="ts">
	import { onMount } from 'svelte';
	import { takeClip } from '$lib/clip';
	import { captureUrl, type Capture } from '@recipe-box/shared';
	import { enhance } from '$app/forms';

	let { form } = $props();
	let busy = $state(false);
	let capture: Capture | null | undefined;
	onMount(() => { capture = takeClip(); });
</script>

<svelte:head><title>Log in · Recipe Box</title></svelte:head>

<div class="login">
	<h1>Recipe Box</h1>
	<form
		method="POST"
		use:enhance={() => {
			busy = true;
			return async ({ update, result }) => {
				if (capture && result.type === 'redirect' && result.location === '/recipes/new') {
					result.location = captureUrl(location.origin, capture).slice(location.origin.length);
				}
				await update();
				busy = false;
			};
		}}
	>
		<label for="password">Password</label>
		<!-- svelte-ignore a11y_autofocus -->
		<input id="password" name="password" type="password" autocomplete="current-password" required autofocus />
		{#if form?.error}<p class="error">{form.error}</p>{/if}
		<button class="btn primary" type="submit" disabled={busy}>Log in</button>
	</form>
</div>

<style>
	.login {
		max-width: 340px;
		margin: 20vh auto 0;
	}
	form {
		display: grid;
		gap: 10px;
	}
</style>
