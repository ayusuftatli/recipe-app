import type { Selection } from './filters';

/** The desktop panel commits each input. A mobile dialog owns an isolated preview until Show. */
export class FilterSession {
	draft = $state<Selection | null>(null);
	open = $state(false);

	constructor(private read: () => Selection, private commit: (next: Selection) => void) {}

	get current() {
		return this.draft ?? this.read();
	}

	show(desktop: boolean) {
		if (desktop) this.open = !this.open;
		else this.draft = this.read();
	}

	update(next: Selection) {
		if (this.draft) this.draft = next;
		else this.commit(next);
	}

	toggle(tag: string) {
		const selected = this.current.tags ?? [];
		const next = selected.includes(tag) ? selected.filter(x => x !== tag) : [...selected, tag];
		this.update({ ...this.current, tags: next.length ? next : undefined });
	}

	close(save = false) {
		if (save && this.draft) this.commit(this.draft);
		this.draft = null;
		this.open = false;
	}
}
