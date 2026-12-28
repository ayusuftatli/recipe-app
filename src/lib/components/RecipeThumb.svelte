<script lang="ts">
	import { pantryImage } from '$lib/pantry';
	import { photoUrl } from '$lib/format';

	let {
		title,
		photo,
		size = 48
	}: {
		title: string;
		/** Photo name. Without one the thumb uses a pantry illustration. */
		photo: string | null;
		size?: number;
	} = $props();
</script>

<img class="thumb" src={photo ? photoUrl(photo, 'thumb') : pantryImage(title)} alt="" loading="lazy" width={size} height={size} />

<style>
	.thumb {
		display: block;
		flex-shrink: 0;
		border-radius: 10px;
		object-fit: cover;
	}
</style>
