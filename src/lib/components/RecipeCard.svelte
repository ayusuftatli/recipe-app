<script lang="ts">
	import { tagCaption } from '$lib/tags';
	import { pantryImage } from '$lib/pantry';
	let {
		href,
		title,
		tags,
		partialCalories,
		photo
	}: {
		href: string;
		title: string;
		tags: string[];
		partialCalories?: boolean;
		/** Thumbnail URL. Without one the card uses a pantry illustration. */
		photo?: string;
	} = $props();
</script>

<a {href} class="recipe-card">
	<img src={photo || pantryImage(title)} alt="" loading="lazy" width="400" height="300" />
	<div class="meta">
		<div class="title">{title}</div>
		{#if tags.length}
			<div class="tags">{tagCaption(tags, partialCalories)}</div>
		{/if}
	</div>
</a>

<style>
	.recipe-card {
		display: flex;
		flex-direction: column;
		height: 100%;
		text-decoration: none;
		color: var(--text);
	}
	img {
		display: block;
		width: 100%;
		height: auto;
		aspect-ratio: 4 / 3;
		object-fit: cover;
		border-radius: 10px;
	}
	.meta { min-width: 0; padding: 10px 0 0; }
	.title {
		font: normal clamp(19px, 1.55vw, 26px)/1.16 Georgia, serif;
		letter-spacing: -.025em;
		overflow-wrap: anywhere;
	}
	.recipe-card:hover .title { color: var(--terra, var(--accent)); }
	.tags {
		margin-top: 5px;
		font-size: .9rem;
		color: var(--muted);
		overflow-wrap: anywhere;
		line-height: 1.4;
	}
	:global(.grid.list) .recipe-card {
		flex-direction: row;
		align-items: center;
		border-bottom: 1px solid var(--border);
		gap: 20px;
		padding: 14px 0;
	}
	:global(.grid.list) img { width: 96px; flex: none; }
	:global(.grid.list) .meta { padding: 0; }
	@media (width < 1024px) {
		.tags { font-size: .82rem; }
		:global(.grid.list) .recipe-card { gap: 14px; padding: 12px 0; }
	}
</style>
