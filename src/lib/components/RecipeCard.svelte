<script lang="ts">
	import { pantryImage } from '$lib/pantry';
	let {
		href,
		title,
		tags,
		photo
	}: {
		href: string;
		title: string;
		tags: string[];
		/** Thumbnail URL. Without one the card uses an illustration on desktop and an initial on mobile. */
		photo?: string;
	} = $props();

	const initial = $derived(([...title.trim()][0] ?? '?').toUpperCase());
</script>

<a {href} class="recipe-card">
	{#if photo}
		<img src={photo} alt="" loading="lazy" width="400" height="400" />
	{:else}
		<div class="letter" style:--image={`url(${pantryImage(title)})`} aria-hidden="true">{initial}</div>
	{/if}
	<div class="meta">
		<div class="title">{title}</div>
		{#if tags.length}
			<div class="tags">{tags.join(' · ')}</div>
		{/if}
	</div>
</a>

<style>
	.recipe-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: 14px;
		overflow: hidden;
		text-decoration: none;
		color: var(--text);
	}
	img,
	.letter {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 1;
		object-fit: cover;
	}
	.letter {
		display: grid;
		place-items: center;
		background: var(--accent-soft);
		color: var(--accent);
		font-size: 4rem;
		font-weight: 700;
		line-height: 1;
	}
	.meta {
		min-width: 0;
		padding: 10px 12px 12px;
	}
	.title {
		font-weight: 600;
		line-height: 1.3;
		overflow-wrap: anywhere;
	}
	.tags {
		margin-top: 2px;
		font-size: 0.8rem;
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	@media (min-width: 1024px) {
		.letter {
			background: var(--image) center / cover;
			color: transparent;
		}

		:global(.pantry ~ main) .recipe-card {
			border: none;
			background: transparent;
			border-radius: 0;
		}
		:global(.pantry ~ main) .recipe-card:hover .title { color: var(--terra); }
		:global(.pantry ~ main) :is(img, .letter) {
			aspect-ratio: 4 / 3;
			border-radius: 10px;
		}
		:global(.pantry ~ main) .meta { padding: 11px 0 0; }
		:global(.pantry ~ main) .title {
			font: normal clamp(19px, 1.55vw, 26px)/1.16 Georgia, serif;
			letter-spacing: -.025em;
		}
		:global(.pantry ~ main) .tags { margin-top: 5px; font-size: .9rem; }
		:global(.grid.list) .recipe-card {
			flex-direction: row;
			align-items: center;
			border-bottom: 1px solid var(--border);
			gap: 20px;
			padding: 14px 0;
		}
		:global(.grid.list) :is(img, .letter) { width: 96px; flex: none; }
		:global(.grid.list) .meta { padding: 0; }
	}
</style>
