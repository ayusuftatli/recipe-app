<script lang="ts">
	import { pantryImage } from '$lib/pantry';
	import { photoUrl } from '$lib/format';

	let {
		title,
		photo,
		size = 48
	}: {
		title: string;
		/** Photo name. Without one the thumb uses an illustration on desktop and an initial on mobile. */
		photo: string | null;
		size?: number;
	} = $props();

	const initial = $derived(([...title.trim()][0] ?? '?').toUpperCase());
</script>

{#if photo}
	<img class="thumb" src={photoUrl(photo, 'thumb')} alt="" loading="lazy" width={size} height={size} />
{:else}
	<span class="thumb letter" style:width="{size}px" style:height="{size}px" style:font-size="{size * 0.45}px" style:--image={`url(${pantryImage(title)})`} aria-hidden="true">{initial}</span>
{/if}

<style>
	.thumb {
		display: block;
		flex-shrink: 0;
		border-radius: 10px;
		object-fit: cover;
	}
	.letter {
		display: grid;
		place-items: center;
		background: var(--accent-soft);
		color: var(--accent);
		font-weight: 700;
		line-height: 1;
	}

	@media (min-width: 1024px) {
		.letter {
			background: var(--image) center / cover;
			color: transparent;
		}
	}
</style>
